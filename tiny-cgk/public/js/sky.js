// The sky over the model: where the sun is, the bank of cloud that hides the edge of the map,
// cloud shadows drifting on the wind, rain, haze and the odd flash of a thunderstorm.
import { WIB } from './timetable.js';

const LAT = -6.1256;
const LON = 106.6558;

/** The sun's elevation in degrees at the airport. */
export function sunElevation(ms) {
	const d = ms / 86400000 - 10957.5; // days since J2000
	const rad = Math.PI / 180;
	const g = (357.529 + 0.98560028 * d) * rad;
	const q = 280.459 + 0.98564736 * d;
	const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
	const e = (23.439 - 0.00000036 * d) * rad;
	const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
	const dec = Math.asin(Math.sin(e) * Math.sin(l));
	const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
	const ha = ((gmst * 15 + LON) * rad - ra + Math.PI * 4) % (Math.PI * 2);
	const alt = Math.asin(Math.sin(LAT * rad) * Math.sin(dec) + Math.cos(LAT * rad) * Math.cos(dec) * Math.cos(ha));
	return alt / rad;
}

const smooth = (a, b, x) => {
	const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
	return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

function rng(seed) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** What a METAR says, reduced to what the picture needs. */
export function readWeather(w) {
	const wx = (w?.wx || '') + ' ' + (w?.raw || '');
	const cover = { FEW: 0.2, SCT: 0.45, BKN: 0.75, OVC: 1, VV: 1 };
	let cloud = 0;
	for (const c of w?.clouds || []) cloud = Math.max(cloud, cover[c.cover] ?? 0);
	const token = (re) => re.test(wx);
	let rain = 0;
	if (token(/(^|\s)-(TS|SH)?RA\b/)) rain = 0.35;
	else if (token(/(^|\s)\+(TS|SH)?RA\b/)) rain = 1;
	else if (token(/(^|\s)(TS|SH|VC|RE)?RA\b/) || token(/\bSHRA\b|\bTSRA\b|\bDZ\b/)) rain = 0.65;
	const thunder = token(/(^|\s)[-+]?(VC)?TS/) ? 1 : 0;
	const visKm = typeof w?.visib === 'number' ? w.visib * 1.609 : typeof w?.visib === 'string' ? 10 : 10;
	const haze = token(/\b(HZ|FU|BR|FG)\b/) ? Math.max(0.25, smooth(9, 2, visKm)) : smooth(8, 3, visKm) * 0.6;
	return {
		cloud: Math.max(cloud, rain ? 0.8 : 0),
		rain,
		thunder,
		haze: Math.min(0.9, haze),
		windDir: typeof w?.wdir === 'number' ? w.wdir : null,
		windKt: w?.wspd ?? 0,
		temp: w?.temp ?? null,
	};
}

export class Sky {
	constructor(clip, rotDeg) {
		this.clip = clip;
		this.rot = (rotDeg * Math.PI) / 180;
		this.wx = { cloud: 0.25, rain: 0, thunder: 0, haze: 0.1, windDir: null, windKt: 5, temp: null };
		this.shown = { ...this.wx };
		this.night = 0;
		this.elevation = 45;
		this.flash = 0;
		this.nextFlash = 6;
		this.ring = this.#buildRing();
		this.tinted = null;
		this.tintKey = '';
		const r = rng(77);
		// Cloud shadows: each a cluster of soft blots, wrapped round a field larger than the island.
		this.shadows = Array.from({ length: 16 }, () => ({ x: r(), y: r(), size: 380 + r() * 620, squash: 0.5 + r() * 0.3, blots: Array.from({ length: 4 }, () => [r() - 0.5, r() - 0.5, 0.5 + r() * 0.6]) }));
		this.drift = [0, 0];
		this.drops = Array.from({ length: 260 }, () => [r(), r(), 0.6 + r() * 0.8]);
		this.override = null;
	}

	setWeather(w) {
		this.wx = readWeather(w);
	}

	/** Moves the sun and eases the weather towards the latest report. */
	update(ms, dt) {
		const o = this.override || {};
		this.elevation = o.elevation ?? sunElevation(ms);
		this.night = smooth(5, -7, this.elevation);
		this.gold = smooth(14, 2, this.elevation) * (1 - smooth(-2, -8, this.elevation));
		const target = { ...this.wx, ...o };
		const k = Math.min(1, dt * 0.25);
		for (const key of ['cloud', 'rain', 'thunder', 'haze']) this.shown[key] += (target[key] - this.shown[key]) * (this.started ? k : 1);
		this.started = true;
		// Shadows drift downwind: the wind blows from windDir, so they travel the other way.
		const from = ((90 - (this.wx.windDir ?? 250)) * Math.PI) / 180 - this.rot;
		const speed = 4 + (this.wx.windKt || 4) * 1.2;
		this.drift[0] -= Math.cos(from) * speed * dt;
		this.drift[1] -= Math.sin(from) * speed * dt;
		if (this.shown.thunder > 0.5) {
			this.nextFlash -= dt;
			if (this.nextFlash <= 0) {
				this.flash = 1;
				this.nextFlash = 5 + Math.random() * 16;
				this.flashAt = [Math.random(), Math.random()];
			}
		}
		this.flash = Math.max(0, this.flash - dt * 4.5);
	}

	/** The colour everything under the sky is multiplied by. */
	tint() {
		const day = [255, 255, 255];
		const dusk = [255, 198, 150];
		const dark = [58, 68, 122];
		let c = mix(day, dusk, this.gold * 0.62);
		c = mix(c, dark, this.night);
		const grey = this.shown.rain * 0.22 + this.shown.cloud * 0.06;
		c = mix(c, [150, 160, 176].map((v, i) => Math.min(v, c[i])), grey);
		return c;
	}

	cloudColour() {
		const day = [246, 248, 249];
		const storm = [188, 195, 204];
		let c = mix(day, storm, Math.max(this.shown.rain * 0.9, (this.shown.cloud - 0.6) * 0.8, 0));
		c = mix(c, [255, 214, 184], this.gold * 0.6);
		c = mix(c, [66, 74, 118], this.night * 0.92);
		return c;
	}

	// ---------------------------------------------------------------- the ring of cloud

	#buildRing() {
		const [, , rx, ry] = this.clip;
		const reach = 2.0; // the texture covers this many radii each way
		const W = 1400;
		const H = Math.round((W * ry) / rx);
		const c = document.createElement('canvas');
		c.width = W;
		c.height = H;
		const ctx = c.getContext('2d');
		const r = rng(2024);
		// Solid cloud everywhere, with a soft-edged hole where the airport is.
		ctx.fillStyle = '#fff';
		ctx.fillRect(0, 0, W, H);
		ctx.save();
		ctx.translate(W / 2, H / 2);
		ctx.scale(W / 2 / reach, H / 2 / reach);
		ctx.globalCompositeOperation = 'destination-out';
		const hole = ctx.createRadialGradient(0, 0, 0.8, 0, 0, 1.08);
		hole.addColorStop(0, 'rgb(0 0 0 / 1)');
		hole.addColorStop(0.55, 'rgb(0 0 0 / 0.85)');
		hole.addColorStop(1, 'rgb(0 0 0 / 0)');
		ctx.fillStyle = hole;
		ctx.fillRect(-reach, -reach, reach * 2, reach * 2);
		ctx.globalCompositeOperation = 'source-over';
		// Billows along the rim, so the edge is cloud-shaped rather than an ellipse.
		for (let i = 0; i < 520; i++) {
			const a = r() * Math.PI * 2;
			const rho = 0.9 + Math.pow(r(), 1.6) * 0.34;
			const size = 0.05 + r() * 0.12;
			const x = Math.cos(a) * rho;
			const y = Math.sin(a) * rho;
			const g = ctx.createRadialGradient(x, y, 0, x, y, size);
			const alpha = 0.35 + r() * 0.5;
			g.addColorStop(0, `rgb(255 255 255 / ${alpha})`);
			g.addColorStop(0.6, `rgb(255 255 255 / ${alpha * 0.55})`);
			g.addColorStop(1, 'rgb(255 255 255 / 0)');
			ctx.fillStyle = g;
			ctx.fillRect(x - size, y - size, size * 2, size * 2);
		}
		ctx.restore();
		// Shading: the same billows again, greyer, on their undersides. Kept apart so it can be tinted.
		const s = document.createElement('canvas');
		s.width = W;
		s.height = H;
		const sx = s.getContext('2d');
		sx.translate(W / 2, H / 2);
		sx.scale(W / 2 / reach, H / 2 / reach);
		const r2 = rng(909);
		for (let i = 0; i < 420; i++) {
			const a = r2() * Math.PI * 2;
			const rho = 0.98 + Math.pow(r2(), 0.8) * 1.3;
			const size = 0.08 + r2() * 0.2;
			const x = Math.cos(a) * rho;
			const y = Math.sin(a) * rho + size * 0.25;
			const g = sx.createRadialGradient(x, y, 0, x, y, size);
			g.addColorStop(0, `rgb(70 92 120 / ${0.03 + r2() * 0.055})`);
			g.addColorStop(1, 'rgb(60 78 104 / 0)');
			sx.fillStyle = g;
			sx.fillRect(x - size, y - size, size * 2, size * 2);
		}
		return { mask: c, shade: s, reach, W, H };
	}

	#tintedRing() {
		const col = this.cloudColour();
		const key = col.map((v) => v >> 2).join(',');
		if (key === this.tintKey && this.tinted) return this.tinted;
		const { mask, shade, W, H } = this.ring;
		const c = this.tinted || document.createElement('canvas');
		c.width = W;
		c.height = H;
		const ctx = c.getContext('2d');
		ctx.globalCompositeOperation = 'source-over';
		ctx.drawImage(mask, 0, 0);
		ctx.globalCompositeOperation = 'source-in';
		ctx.fillStyle = `rgb(${col[0]} ${col[1]} ${col[2]})`;
		ctx.fillRect(0, 0, W, H);
		ctx.globalCompositeOperation = 'source-atop';
		ctx.globalAlpha = 1 - this.night * 0.6;
		ctx.drawImage(shade, 0, 0);
		ctx.globalAlpha = 1;
		this.tinted = c;
		this.tintKey = key;
		return c;
	}

	// ---------------------------------------------------------------- drawing (device pixels)

	/** Soft shadows of the scattered cloud, moving over the ground. Before the night falls on the map. */
	drawShadows(ctx, view) {
		const amount = this.shown.cloud * (1 - this.night * 0.8);
		if (amount < 0.05) return;
		const [cx, cy, rx, ry] = this.clip;
		const fieldW = rx * 3.2;
		const fieldH = ry * 3.2;
		const count = Math.round(4 + amount * 12);
		const k = view.scale * view.dpr;
		ctx.save();
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		for (let i = 0; i < count; i++) {
			const s = this.shadows[i];
			const wx = cx - fieldW / 2 + ((((s.x * fieldW + this.drift[0]) % fieldW) + fieldW) % fieldW);
			const wy = cy - fieldH / 2 + ((((s.y * fieldH + this.drift[1]) % fieldH) + fieldH) % fieldH);
			for (const [bx, by, bs] of s.blots) {
				const r = s.size * bs * k;
				const [px, py] = view.toScreen(wx + bx * s.size, wy + by * s.size * s.squash);
				const x = px * view.dpr;
				const y = py * view.dpr;
				if (x < -r || y < -r || x > view.canvas.width + r || y > view.canvas.height + r) continue;
				const g = ctx.createRadialGradient(x, y, 0, x, y, r);
				g.addColorStop(0, `rgb(40 50 80 / ${0.1 + amount * 0.07})`);
				g.addColorStop(0.6, `rgb(40 50 80 / ${0.05 + amount * 0.04})`);
				g.addColorStop(1, 'rgb(40 50 80 / 0)');
				ctx.fillStyle = g;
				ctx.fillRect(x - r, y - r * s.squash, r * 2, r * 2 * s.squash);
			}
		}
		ctx.restore();
	}

	/** Darkens what has been drawn so far to the hour and the weather. */
	drawTint(ctx, view) {
		const c = this.tint();
		if (c[0] > 252 && c[1] > 252 && c[2] > 252) return;
		ctx.save();
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.globalCompositeOperation = 'multiply';
		ctx.fillStyle = `rgb(${c[0]} ${c[1]} ${c[2]})`;
		ctx.fillRect(0, 0, view.canvas.width, view.canvas.height);
		ctx.restore();
	}

	/** Haze: a pale veil over the ground, thicker by day. */
	drawHaze(ctx, view) {
		const a = this.shown.haze * 0.13 * (1 - this.night * 0.7);
		if (a < 0.02) return;
		const col = mix([232, 222, 200], [70, 78, 110], this.night);
		ctx.save();
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.fillStyle = `rgb(${col[0]} ${col[1]} ${col[2]} / ${a})`;
		ctx.fillRect(0, 0, view.canvas.width, view.canvas.height);
		ctx.restore();
	}

	/** The bank of cloud round the island, and plain cloud beyond it. */
	drawRing(ctx, view, time) {
		const [cx, cy, rx, ry] = this.clip;
		const { reach } = this.ring;
		const tex = this.#tintedRing();
		const col = this.cloudColour();
		const k = view.scale * view.dpr;
		// A slow breathing of the rim.
		const sway = 1 + Math.sin(time / 19) * 0.006;
		const w = rx * 2 * reach * k * sway;
		const h = ry * 2 * reach * k * sway;
		const [px, py] = view.toScreen(cx, cy);
		const x = px * view.dpr - w / 2 + Math.sin(time / 31) * 14 * k;
		const y = py * view.dpr - h / 2 + Math.cos(time / 43) * 10 * k;
		const W = view.canvas.width;
		const H = view.canvas.height;
		ctx.save();
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.fillStyle = `rgb(${col[0]} ${col[1]} ${col[2]})`;
		// Whatever of the screen lies outside the texture is solid cloud.
		if (x > 0) ctx.fillRect(0, 0, Math.ceil(x) + 1, H);
		if (y > 0) ctx.fillRect(0, 0, W, Math.ceil(y) + 1);
		if (x + w < W) ctx.fillRect(Math.floor(x + w) - 1, 0, W - (x + w) + 2, H);
		if (y + h < H) ctx.fillRect(0, Math.floor(y + h) - 1, W, H - (y + h) + 2);
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(tex, x, y, w, h);
		ctx.restore();
	}

	drawRain(ctx, view, time) {
		const amount = this.shown.rain;
		const W = view.canvas.width;
		const H = view.canvas.height;
		ctx.save();
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		if (amount > 0.03) {
			const n = Math.round(this.drops.length * Math.min(1, 0.3 + amount * 0.7));
			const len = (14 + amount * 22) * view.dpr;
			ctx.strokeStyle = `rgb(225 235 245 / ${0.16 + amount * 0.2})`;
			ctx.lineWidth = view.dpr;
			ctx.beginPath();
			for (let i = 0; i < n; i++) {
				const [dx, dy, sp] = this.drops[i];
				const fall = (time * (0.9 + sp) * 1.4 + dy) % 1;
				const x = ((dx + fall * 0.16) % 1) * (W + 80) - 40;
				const y = fall * (H + len * 2) - len;
				ctx.moveTo(x, y);
				ctx.lineTo(x - len * 0.22, y + len);
			}
			ctx.stroke();
		}
		if (this.flash > 0.02) {
			ctx.fillStyle = `rgb(235 240 255 / ${this.flash * 0.34})`;
			ctx.fillRect(0, 0, W, H);
		}
		ctx.restore();
	}
}

/** The runway direction the wind asks for: +1 for the 07s, -1 for the 25s. */
export function flowFor(wx, ms) {
	if (wx && typeof wx.windDir === 'number' && wx.windKt >= 4) {
		const diff = (((wx.windDir - 68) % 360) + 540) % 360 - 180; // angle off the 07 direction
		return Math.abs(diff) <= 90 ? 1 : -1;
	}
	// Calm or variable: the west monsoon (roughly November to April) favours the 25s.
	const month = new Date(ms + WIB).getUTCMonth();
	return month >= 10 || month <= 3 ? -1 : 1;
}
