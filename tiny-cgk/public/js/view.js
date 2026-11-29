// The camera, the pointer, and the tiles of the base map.
import { LIFT, PALETTE } from './basemap.js';

const TILE = 512;
const MAX_TILES = 110;

export class View {
	constructor(canvas, basemap, clip) {
		this.canvas = canvas;
		this.ctx = canvas.getContext('2d', { alpha: false });
		this.basemap = basemap;
		this.clip = clip; // [cx, cy, rx, ry] of the visible island
		this.x = clip[0];
		this.y = clip[1];
		this.scale = 0.2; // CSS pixels per metre
		this.dpr = 1;
		this.w = 0;
		this.h = 0;
		this.tiles = new Map();
		this.lights = new Map();
		this.queue = new Map();
		this.backdrop = null;
		this.onclick = null;
		this.onhover = null;
		this.ongrab = null;
		this.fly = null;
		this.velocity = [0, 0];
		this.#listen();
		this.resize();
	}

	resize() {
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		const w = window.innerWidth;
		const h = window.innerHeight;
		if (w === this.w && h === this.h && dpr === this.dpr) return;
		this.w = w;
		this.h = h;
		this.dpr = dpr;
		this.canvas.width = Math.round(w * dpr);
		this.canvas.height = Math.round(h * dpr);
		this.minScale = Math.min(w / (this.clip[2] * 2.9), h / (this.clip[3] * 2.9));
		this.maxScale = 5;
		this.scale = Math.max(this.minScale, Math.min(this.maxScale, this.scale));
	}

	/** The scale and centre that show the whole airport, clear of a panel `left` pixels wide. */
	home(left = 0) {
		const [cx, cy, rx, ry] = this.clip;
		// The whole island with its rim of cloud; on an upright phone, just the airfield from fence to fence.
		const island = Math.min((this.w - left) / (rx * 2.02), this.h / (ry * 2.02));
		const scale = Math.max(this.minScale, this.w < this.h ? Math.max(island, this.w / 6100) : island);
		return { x: cx - left / 2 / scale, y: cy, scale };
	}

	toScreen(x, y, alt = 0) {
		return [(x - this.x) * this.scale + this.w / 2, (this.y - y - alt * LIFT) * this.scale + this.h / 2];
	}

	toWorld(sx, sy) {
		return [(sx - this.w / 2) / this.scale + this.x, this.y - (sy - this.h / 2) / this.scale];
	}

	zoomAt(sx, sy, factor) {
		const [wx, wy] = this.toWorld(sx, sy);
		this.scale = Math.max(this.minScale, Math.min(this.maxScale, this.scale * factor));
		this.x = wx - (sx - this.w / 2) / this.scale;
		this.y = wy + (sy - this.h / 2) / this.scale;
		this.#clamp();
	}

	#clamp() {
		const [cx, cy, rx, ry] = this.clip;
		this.x = Math.max(cx - rx, Math.min(cx + rx, this.x));
		this.y = Math.max(cy - ry, Math.min(cy + ry, this.y));
	}

	flyTo(target, ms = 900) {
		this.fly = { from: { x: this.x, y: this.y, scale: this.scale }, to: target, t0: performance.now(), ms };
		this.velocity = [0, 0];
	}

	/** Advances a flight of the camera, or the glide after a flick. */
	step(now, dt) {
		if (this.fly) {
			const { from, to, t0, ms } = this.fly;
			const t = Math.min(1, (now - t0) / ms);
			const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
			this.x = from.x + (to.x - from.x) * e;
			this.y = from.y + (to.y - from.y) * e;
			this.scale = Math.exp(Math.log(from.scale) + (Math.log(to.scale ?? from.scale) - Math.log(from.scale)) * e);
			if (t >= 1) this.fly = null;
		} else if (!this.dragging && (Math.abs(this.velocity[0]) > 2 || Math.abs(this.velocity[1]) > 2)) {
			this.x -= (this.velocity[0] * dt) / this.scale;
			this.y += (this.velocity[1] * dt) / this.scale;
			const k = Math.exp(-dt * 4.5);
			this.velocity[0] *= k;
			this.velocity[1] *= k;
			this.#clamp();
		}
	}

	#listen() {
		const c = this.canvas;
		const pointers = new Map();
		let moved = 0;
		let pinch = 0;
		let last = null;
		c.addEventListener('pointerdown', (e) => {
			c.setPointerCapture(e.pointerId);
			pointers.set(e.pointerId, [e.clientX, e.clientY]);
			moved = 0;
			this.velocity = [0, 0];
			last = { x: e.clientX, y: e.clientY, t: performance.now() };
			if (pointers.size === 2) {
				const [a, b] = [...pointers.values()];
				pinch = Math.hypot(a[0] - b[0], a[1] - b[1]);
			}
			this.dragging = true;
		});
		c.addEventListener('pointermove', (e) => {
			const prev = pointers.get(e.pointerId);
			if (!prev) {
				this.onhover?.(e.clientX, e.clientY);
				return;
			}
			const dx = e.clientX - prev[0];
			const dy = e.clientY - prev[1];
			pointers.set(e.pointerId, [e.clientX, e.clientY]);
			moved += Math.abs(dx) + Math.abs(dy);
			if (moved > 5 && !this.grabbed) {
				this.grabbed = true;
				this.fly = null;
				this.ongrab?.();
				c.classList.add('dragging');
			}
			if (pointers.size === 1) {
				if (moved > 5) {
					this.x -= dx / this.scale;
					this.y += dy / this.scale;
					this.#clamp();
					const now = performance.now();
					const dt = Math.max(1, now - last.t) / 1000;
					this.velocity = [0.6 * this.velocity[0] + (0.4 * (e.clientX - last.x)) / dt, 0.6 * this.velocity[1] + (0.4 * (e.clientY - last.y)) / dt];
					last = { x: e.clientX, y: e.clientY, t: now };
				}
			} else if (pointers.size === 2) {
				const [a, b] = [...pointers.values()];
				const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
				const mx = (a[0] + b[0]) / 2;
				const my = (a[1] + b[1]) / 2;
				this.x -= dx / 2 / this.scale;
				this.y += dy / 2 / this.scale;
				if (pinch > 0) this.zoomAt(mx, my, d / pinch);
				pinch = d;
			}
		});
		const up = (e) => {
			if (!pointers.has(e.pointerId)) return;
			pointers.delete(e.pointerId);
			if (pointers.size === 0) {
				this.dragging = false;
				c.classList.remove('dragging');
				if (moved <= 5 && e.type === 'pointerup') this.onclick?.(e.clientX, e.clientY);
				if (performance.now() - (last?.t ?? 0) > 90) this.velocity = [0, 0];
				this.grabbed = false;
			}
			pinch = 0;
		};
		c.addEventListener('pointerup', up);
		c.addEventListener('pointercancel', up);
		c.addEventListener(
			'wheel',
			(e) => {
				e.preventDefault();
				this.fly = null;
				const unit = e.deltaMode === 1 ? 32 : 1;
				// A pinch on a trackpad arrives as a wheel with ctrl held, in much smaller steps.
				const k = e.ctrlKey ? 0.012 : 0.0018;
				this.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * unit * k));
				this.ongrab?.('zoom');
			},
			{ passive: false },
		);
		c.addEventListener('dblclick', (e) => {
			const [x, y] = this.toWorld(e.clientX, e.clientY);
			this.flyTo({ x, y, scale: Math.min(this.maxScale, this.scale * 2) }, 420);
		});
		window.addEventListener('resize', () => this.resize());
	}

	// ------------------------------------------------------------------ tiles

	#level() {
		return Math.round(2 * Math.log2(this.scale * this.dpr * 16));
	}

	/** Renders the whole island once, small, to stand in for tiles that are not painted yet. */
	buildBackdrop() {
		const [cx, cy, rx, ry] = this.clip;
		const s = 0.21;
		const c = document.createElement('canvas');
		c.width = Math.ceil(rx * 2 * s);
		c.height = Math.ceil(ry * 2 * s);
		const ctx = c.getContext('2d', { alpha: false });
		// drawTile paints a square; clip the canvas to it by painting the larger square.
		const size = Math.max(c.width, c.height);
		this.basemap.drawTile(ctx, size, s, cx - rx, cy + ry, s);
		this.backdrop = { canvas: c, x0: cx - rx, y1: cy + ry, s };
	}

	#touch(cache, key) {
		const t = cache.get(key);
		if (t) {
			cache.delete(key);
			cache.set(key, t);
		}
		return t;
	}

	#store(cache, key, canvas) {
		cache.set(key, canvas);
		while (cache.size > MAX_TILES) {
			const [old, c] = cache.entries().next().value;
			c.width = c.height = 0;
			cache.delete(old);
		}
	}

	/** Paints queued tiles until the time allowed this frame is spent. Returns how many are still waiting. */
	pump(budget = 7) {
		if (!this.queue.size) return 0;
		const start = performance.now();
		const level = this.#level();
		const jobs = [...this.queue.values()].filter((j) => j.level === level);
		this.queue.clear();
		jobs.sort((a, b) => a.d - b.d);
		let i = 0;
		for (; i < jobs.length; i++) {
			if (i > 0 && performance.now() - start > budget) break;
			const j = jobs[i];
			const c = document.createElement('canvas');
			c.width = c.height = TILE;
			if (j.lights) {
				this.basemap.drawLights(c.getContext('2d'), TILE, j.s, j.x0, j.y1, j.s / this.dpr);
				this.#store(this.lights, j.key, c);
			} else {
				this.basemap.drawTile(c.getContext('2d', { alpha: false }), TILE, j.s, j.x0, j.y1, j.s / this.dpr);
				this.#store(this.tiles, j.key, c);
			}
		}
		for (; i < jobs.length; i++) this.queue.set((jobs[i].lights ? 'L' : '') + jobs[i].key, jobs[i]);
		return this.queue.size;
	}

	/** Composites the base map, and over it the night with its lamps (night is 0 by day, 1 in full dark). */
	drawBase(night = 0, tint = null) {
		const { ctx, dpr } = this;
		const W = this.canvas.width;
		const H = this.canvas.height;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.fillStyle = PALETTE.land;
		ctx.fillRect(0, 0, W, H);
		const D = this.scale * dpr; // device pixels per metre
		const level = this.#level();
		const s = Math.pow(2, level / 2) / 16;
		const span = TILE / s;
		const [wx0, wy1] = this.toWorld(0, 0);
		const [wx1, wy0] = this.toWorld(this.w, this.h);
		const tx0 = Math.floor(wx0 / span);
		const tx1 = Math.floor(wx1 / span);
		const ty0 = Math.floor(-wy1 / span);
		const ty1 = Math.floor(-wy0 / span);
		const ox = (this.w / 2) * dpr - this.x * D;
		const oy = (this.h / 2) * dpr + this.y * D;
		const visible = [];
		let missing = false;
		for (let ty = ty0; ty <= ty1; ty++) {
			for (let tx = tx0; tx <= tx1; tx++) {
				const key = `${level}:${tx}:${ty}`;
				const job = { key, level, s, x0: tx * span, y1: -ty * span, d: Math.hypot((tx + 0.5) * span - this.x, -(ty + 0.5) * span - this.y) };
				const tile = this.#touch(this.tiles, key);
				if (!tile) {
					missing = true;
					this.queue.set(key, job);
				}
				visible.push({ job, tile });
			}
		}
		if (missing && this.backdrop) {
			const b = this.backdrop;
			const k = D / b.s;
			ctx.imageSmoothingQuality = 'high';
			ctx.drawImage(b.canvas, ox + b.x0 * D, oy - b.y1 * D, b.canvas.width * k, b.canvas.height * k);
		}
		const k = D / s;
		for (const { job, tile } of visible) {
			if (!tile) continue;
			const px = Math.round(ox + job.x0 * D);
			const py = Math.round(oy - job.y1 * D);
			const px1 = Math.round(ox + (job.x0 + span) * D);
			const py1 = Math.round(oy - (job.y1 - span) * D);
			ctx.drawImage(tile, px, py, px1 - px, py1 - py);
		}
		this.visibleTiles = visible;
		this.tileGeom = { D, s, span, ox, oy, k };
	}

	/** The lamps of the night tiles, added over whatever has been drawn (and darkened) so far. */
	drawLights(alpha) {
		if (alpha <= 0.01 || !this.visibleTiles) return;
		const { ctx } = this;
		const { D, span, ox, oy } = this.tileGeom;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.globalCompositeOperation = 'lighter';
		ctx.globalAlpha = alpha;
		for (const { job } of this.visibleTiles) {
			const tile = this.#touch(this.lights, job.key);
			if (!tile) {
				this.queue.set('L' + job.key, { ...job, lights: true, d: job.d + 1 });
				continue;
			}
			const px = Math.round(ox + job.x0 * D);
			const py = Math.round(oy - job.y1 * D);
			const px1 = Math.round(ox + (job.x0 + span) * D);
			const py1 = Math.round(oy - (job.y1 - span) * D);
			ctx.drawImage(tile, px, py, px1 - px, py1 - py);
		}
		ctx.globalAlpha = 1;
		ctx.globalCompositeOperation = 'source-over';
	}

	/** Sets the context so that drawing is in CSS pixels. */
	screenSpace() {
		this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
	}
}
