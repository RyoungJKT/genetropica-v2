// Street life around the airfield: cars, taxis, buses and motorbikes on the bigger roads (keeping
// left, as Indonesia does), and kites over the kampungs on a dry afternoon. All of it is scenery.
import { localHour } from './timetable.js';

const SPEED = { m: 21, p: 12.5, s: 10.5, t: 8.5 };
const SPACING = { m: 170, p: 240, s: 330, t: 620 };
const CAR_COLOURS = ['#f4f4f2', '#e9e9e6', '#d9dcdf', '#9aa3ab', '#3b4047', '#22262b', '#b3261e', '#8a8f96', '#c9c2b2', '#5b7896'];

function hash(i) {
	let x = (i + 1) * 2654435761;
	x ^= x >>> 15;
	x = Math.imul(x, 2246822519);
	x ^= x >>> 13;
	return (x >>> 0) / 4294967296;
}

export class Traffic {
	constructor(map, view) {
		this.view = view;
		this.clip = map.meta.clip;
		// Each road as a line that can be driven, and where its ends join others.
		const ways = [];
		const joins = new Map();
		const key = (x, y) => `${x},${y}`;
		for (const r of map.roads) {
			if (!SPEED[r.k]) continue;
			const n = r.p.length / 2;
			const pts = new Float32Array(r.p.length);
			const s = new Float32Array(n);
			for (let i = 0; i < r.p.length; i++) pts[i] = r.p[i] / 10;
			for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]);
			if (s[n - 1] < 8) continue;
			const w = { k: r.k, o: r.o || 0, pts, s, len: s[n - 1], a: key(r.p[0], r.p[1]), b: key(r.p[r.p.length - 2], r.p[r.p.length - 1]), i: ways.length };
			ways.push(w);
			for (const end of [w.a, w.b]) {
				if (!joins.has(end)) joins.set(end, []);
				joins.get(end).push(w);
			}
		}
		this.ways = ways;
		this.joins = joins;
		this.cars = [];
		let id = 0;
		for (const w of ways) {
			const count = w.len / SPACING[w.k];
			const n = Math.floor(count) + (hash(w.i) < count % 1 ? 1 : 0);
			for (let i = 0; i < n; i++) {
				const h = hash(id * 13 + 7);
				const dir = w.o ? w.o : h < 0.5 ? 1 : -1;
				// What it is: mostly cars, some of the blue taxis, motorbikes, a few buses and lorries.
				const r = hash(id * 31 + 3);
				let kind = 'car';
				if (r < 0.2 && w.k !== 'm') kind = 'bike';
				else if (r < 0.3) kind = 'taxi';
				else if (r < 0.345) kind = 'bus';
				else if (r < 0.4) kind = 'lorry';
				this.cars.push({ w, dir, s: hash(id * 17 + 1) * w.len, kind, v: SPEED[w.k] * (0.82 + hash(id * 19) * 0.36) * (kind === 'bus' || kind === 'lorry' ? 0.85 : 1), lane: w.o ? (hash(id * 23) < 0.5 ? -1.7 : 1.7) : 1.9, colour: CAR_COLOURS[Math.floor(hash(id * 29) * CAR_COLOURS.length)], share: hash(id * 37), x: 0, y: 0, ang: 0 });
				id++;
			}
		}
		// Kites fly over the houses: one over each of a few residential areas.
		const homes = (map.areas.residential || []).map((r) => (Array.isArray(r[0]) ? r[0] : r));
		this.kites = [];
		homes.forEach((ring, i) => {
			if (hash(i * 5 + 2) > 0.34 || this.kites.length >= 7) return;
			let x = 0;
			let y = 0;
			for (let k = 0; k < ring.length; k += 2) {
				x += ring[k] / 10;
				y += ring[k + 1] / 10;
			}
			const n = ring.length / 2;
			x /= n;
			y /= n;
			// Not on the approach paths, and not on the airfield.
			if (Math.abs(y - 1400) < 420 || Math.abs(y + 1240) < 320 || Math.hypot((x - this.clip[0]) / this.clip[2], (y - this.clip[1]) / this.clip[3]) > 0.97) return;
			this.kites.push({ x, y, h: 45 + hash(i) * 50, colour: ['#e4572e', '#f2b134', '#3a86c8', '#d63f8c', '#2f9e77'][i % 5], seed: hash(i * 3) * 10 });
		});
		this.busy = 1;
		this.kiteShow = 0;
	}

	update(now, dt, sky) {
		const hour = localHour(now);
		// The roads empty out in the small hours.
		this.busy = hour < 4.5 ? 0.22 : hour < 6 ? 0.22 + (hour - 4.5) * 0.5 : hour > 22 ? Math.max(0.3, 1 - (hour - 22) * 0.35) : 1;
		const flying = hour > 14.5 && hour < 18.2 && sky.shown.rain < 0.1 ? 1 : 0;
		this.kiteShow += (flying - this.kiteShow) * Math.min(1, dt * 0.5);
		const step = Math.min(dt, 1.5);
		for (const c of this.cars) {
			c.s += c.v * step * c.dir;
			let guard = 0;
			while ((c.s > c.w.len || c.s < 0) && guard++ < 4) this.#turn(c);
		}
	}

	/** At the end of a road: carry on along whatever leaves the junction most nearly straight ahead. */
	#turn(c) {
		const w = c.w;
		const forward = c.dir > 0;
		const over = forward ? c.s - w.len : -c.s;
		const node = forward ? w.b : w.a;
		const n = w.pts.length;
		const ang = forward ? Math.atan2(w.pts[n - 1] - w.pts[n - 3], w.pts[n - 2] - w.pts[n - 4]) : Math.atan2(w.pts[1] - w.pts[3], w.pts[0] - w.pts[2]);
		const options = [];
		for (const o of this.joins.get(node) || []) {
			if (o === w) continue;
			const dir = o.a === node ? 1 : -1;
			if (o.o && o.o !== dir) continue;
			const m = o.pts.length;
			const oa = dir > 0 ? Math.atan2(o.pts[3] - o.pts[1], o.pts[2] - o.pts[0]) : Math.atan2(o.pts[m - 3] - o.pts[m - 1], o.pts[m - 4] - o.pts[m - 2]);
			let d = Math.abs(oa - ang) % (Math.PI * 2);
			if (d > Math.PI) d = Math.PI * 2 - d;
			if (d > 2.2) continue;
			options.push([o, dir, Math.exp(-d * d * 1.6) * (o.k === w.k ? 2 : 1)]);
		}
		if (!options.length) {
			// A dead end, or the edge of the map: come in again somewhere else.
			const o = this.ways[Math.floor(Math.random() * this.ways.length)];
			c.w = o;
			c.dir = o.o ? o.o : Math.random() < 0.5 ? 1 : -1;
			c.s = c.dir > 0 ? 0 : o.len;
			c.v = SPEED[o.k] * (0.82 + Math.random() * 0.36);
			c.lane = o.o ? (Math.random() < 0.5 ? -1.7 : 1.7) : 1.9;
			return;
		}
		let total = 0;
		for (const o of options) total += o[2];
		let r = Math.random() * total;
		let pick = options[0];
		for (const o of options) {
			r -= o[2];
			if (r <= 0) {
				pick = o;
				break;
			}
		}
		c.w = pick[0];
		c.dir = pick[1];
		c.s = c.dir > 0 ? over : c.w.len - over;
		c.v = SPEED[c.w.k] * (c.v / SPEED[w.k]);
		c.lane = c.w.o ? (c.lane < 0 ? -1.7 : 1.7) : 1.9;
	}

	#place(c) {
		const { pts, s } = c.w;
		const d = Math.max(0, Math.min(c.w.len, c.s));
		let lo = 0;
		let hi = s.length - 1;
		while (hi - lo > 1) {
			const mid = (lo + hi) >> 1;
			if (s[mid] <= d) lo = mid;
			else hi = mid;
		}
		const t = (d - s[lo]) / (s[hi] - s[lo] || 1);
		const dx = pts[hi * 2] - pts[lo * 2];
		const dy = pts[hi * 2 + 1] - pts[lo * 2 + 1];
		const ang = Math.atan2(dy, dx) + (c.dir > 0 ? 0 : Math.PI);
		// Keep left: to the left of the way it is going.
		const off = c.w.o ? c.lane : c.lane;
		c.x = pts[lo * 2] + dx * t - Math.sin(ang) * off;
		c.y = pts[lo * 2 + 1] + dy * t + Math.cos(ang) * off;
		c.ang = ang;
	}

	draw(ctx) {
		const { view } = this;
		const k = view.scale;
		if (k < 0.3) return;
		const [x0, y1] = view.toWorld(-20, -20);
		const [x1, y0] = view.toWorld(view.w + 20, view.h + 20);
		this.shown = [];
		for (const c of this.cars) {
			if (c.share > this.busy) continue;
			// A quick reject on the road's first point saves placing every car on the map.
			this.#place(c);
			if (c.x < x0 || c.x > x1 || c.y < y0 || c.y > y1) continue;
			this.shown.push(c);
			const [sx, sy] = view.toScreen(c.x, c.y);
			const size = { car: [4.4, 1.9], taxi: [4.5, 1.9], bike: [2.0, 0.8], bus: [11.5, 2.6], lorry: [8.5, 2.5] }[c.kind];
			const L = Math.max(c.kind === 'bike' ? 1.6 : 2.6, size[0] * k);
			const W = Math.max(c.kind === 'bike' ? 1 : 1.5, size[1] * k);
			ctx.save();
			ctx.translate(sx, sy);
			ctx.rotate(-c.ang);
			if (k > 0.9) {
				ctx.fillStyle = 'rgb(30 28 45 / 0.25)';
				ctx.fillRect(-L / 2 + 0.6 * k, -W / 2 + 0.7 * k, L, W);
			}
			ctx.beginPath();
			ctx.roundRect(-L / 2, -W / 2, L, W, Math.min(W / 2, 0.5 * k + 0.4));
			ctx.fillStyle = c.kind === 'taxi' ? '#2d7fd3' : c.kind === 'bus' ? '#f4f4f0' : c.kind === 'lorry' ? '#d8a23a' : c.kind === 'bike' ? '#2c2f33' : c.colour;
			ctx.fill();
			if (k > 1.3 && c.kind !== 'bike') {
				// A windscreen and a rear window; a stripe along a bus.
				ctx.fillStyle = 'rgb(30 45 60 / 0.7)';
				ctx.fillRect(L * 0.12, -W * 0.38, L * 0.16, W * 0.76);
				if (c.kind === 'bus') {
					ctx.fillStyle = '#1d6fb8';
					ctx.fillRect(-L / 2, -W * 0.12, L * 0.6, W * 0.24);
				} else if (c.kind === 'lorry') {
					ctx.fillStyle = '#eef0ee';
					ctx.fillRect(-L / 2, -W / 2, L * 0.68, W);
				} else ctx.fillRect(-L * 0.3, -W * 0.36, L * 0.12, W * 0.72);
			} else if (c.kind === 'bike' && k > 1.3) {
				// The rider, in the green jacket of the ride-hailing drivers as often as not.
				ctx.beginPath();
				ctx.arc(0, 0, W * 0.75, 0, Math.PI * 2);
				ctx.fillStyle = c.share < 0.45 ? '#27a35a' : '#5d6670';
				ctx.fill();
			}
			ctx.restore();
		}
	}

	drawLamps(ctx, night) {
		const { view } = this;
		if (night < 0.2 || view.scale < 0.45 || !this.shown) return;
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		const r = Math.max(2.5, 7 * view.scale);
		for (const c of this.shown) {
			const [sx, sy] = view.toScreen(c.x + Math.cos(c.ang) * 4, c.y + Math.sin(c.ang) * 4);
			const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
			g.addColorStop(0, `rgb(255 244 214 / ${0.75 * night})`);
			g.addColorStop(1, 'rgb(255 244 214 / 0)');
			ctx.fillStyle = g;
			ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
			if (view.scale > 0.9) {
				const [tx, ty] = view.toScreen(c.x - Math.cos(c.ang) * 2.4, c.y - Math.sin(c.ang) * 2.4);
				ctx.fillStyle = `rgb(255 40 30 / ${0.8 * night})`;
				ctx.fillRect(tx - 1, ty - 1, 2, 2);
			}
		}
		ctx.restore();
	}

	/** Layang-layang: diamonds on long strings, tugging in the afternoon wind. */
	drawKites(ctx, time) {
		const { view } = this;
		if (this.kiteShow < 0.03 || view.scale < 0.22) return;
		ctx.save();
		ctx.globalAlpha = this.kiteShow;
		for (const kite of this.kites) {
			const sway = Math.sin(time * 0.7 + kite.seed) * 9 + Math.sin(time * 1.9 + kite.seed * 2) * 3;
			const bob = Math.sin(time * 1.1 + kite.seed * 3) * 5;
			const [gx, gy] = view.toScreen(kite.x, kite.y);
			const [kx, ky] = view.toScreen(kite.x + 26 + sway, kite.y + 8, kite.h + bob);
			if (kx < -40 || ky < -40 || kx > view.w + 40 || ky > view.h + 40) continue;
			ctx.beginPath();
			ctx.moveTo(gx, gy);
			ctx.quadraticCurveTo((gx + kx) / 2 + 6, (gy + ky) / 2 + 10, kx, ky);
			ctx.strokeStyle = 'rgb(60 60 70 / 0.45)';
			ctx.lineWidth = 0.7;
			ctx.stroke();
			const s = Math.max(3.2, 5.5 * view.scale);
			const tilt = Math.sin(time * 1.3 + kite.seed) * 0.25;
			ctx.save();
			ctx.translate(kx, ky);
			ctx.rotate(tilt);
			ctx.beginPath();
			ctx.moveTo(0, -s * 1.3);
			ctx.lineTo(s, 0);
			ctx.lineTo(0, s * 1.5);
			ctx.lineTo(-s, 0);
			ctx.closePath();
			ctx.fillStyle = kite.colour;
			ctx.fill();
			ctx.strokeStyle = 'rgb(255 255 255 / 0.7)';
			ctx.lineWidth = 0.6;
			ctx.stroke();
			// A tail of ribbon.
			ctx.beginPath();
			ctx.moveTo(0, s * 1.5);
			ctx.quadraticCurveTo(s * 0.9 * Math.sin(time * 3 + kite.seed), s * 2.6, 0, s * 3.6);
			ctx.strokeStyle = kite.colour;
			ctx.lineWidth = 1;
			ctx.stroke();
			ctx.restore();
		}
		ctx.restore();
	}
}
