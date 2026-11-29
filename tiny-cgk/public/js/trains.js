// The two railways of the airport, run to the clock: the Kalayang skytrain shuttling between the
// terminals on its viaduct, and the airport train to Jakarta. Neither publishes live positions, so
// these are timetabled, not tracked.
import { LIFT } from './basemap.js';

/** Joins the mapped pieces of track into a graph and finds the line between two places. */
function trackBetween(rails, kind, from, to) {
	const ids = new Map();
	const pts = [];
	const adj = [];
	const id = (x, y) => {
		const key = `${x},${y}`;
		let i = ids.get(key);
		if (i == null) {
			i = pts.length;
			ids.set(key, i);
			pts.push([x / 10, y / 10]);
			adj.push([]);
		}
		return i;
	};
	for (const r of rails) {
		if (r.k !== kind || r.y) continue;
		for (let k = 0; k < r.p.length - 2; k += 2) {
			const a = id(r.p[k], r.p[k + 1]);
			const b = id(r.p[k + 2], r.p[k + 3]);
			const d = Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]);
			adj[a].push([b, d]);
			adj[b].push([a, d]);
		}
	}
	if (!pts.length) return null;
	const nearest = (p) => {
		let best = 0;
		let bd = Infinity;
		pts.forEach((q, i) => {
			const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
			if (d < bd) {
				bd = d;
				best = i;
			}
		});
		return best;
	};
	const start = nearest(from);
	const dist = new Array(pts.length).fill(Infinity);
	const prev = new Array(pts.length).fill(-1);
	dist[start] = 0;
	const open = new Set([start]);
	while (open.size) {
		let u = -1;
		for (const i of open) if (u < 0 || dist[i] < dist[u]) u = i;
		open.delete(u);
		for (const [v, d] of adj[u]) {
			if (dist[u] + d < dist[v]) {
				dist[v] = dist[u] + d;
				prev[v] = u;
				open.add(v);
			}
		}
	}
	// With no destination given, run to the far end of the track.
	let end = to ? nearest(to) : dist.reduce((best, d, i) => (d < Infinity && d > dist[best] ? i : best), start);
	if (dist[end] === Infinity) return null;
	const line = [];
	for (let i = end; i >= 0; i = prev[i]) line.push(pts[i]);
	return line.reverse();
}

class Line {
	constructor(pts) {
		this.pts = pts;
		this.s = [0];
		for (let i = 1; i < pts.length; i++) this.s.push(this.s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
		this.length = this.s[this.s.length - 1];
	}
	at(s) {
		const c = Math.max(0, Math.min(this.length, s));
		let lo = 0;
		let hi = this.s.length - 1;
		while (hi - lo > 1) {
			const mid = (lo + hi) >> 1;
			if (this.s[mid] <= c) lo = mid;
			else hi = mid;
		}
		const a = this.pts[lo];
		const b = this.pts[hi];
		const t = (c - this.s[lo]) / (this.s[hi] - this.s[lo] || 1);
		return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[1] - a[1], b[0] - a[0])];
	}
	project(p) {
		let best = 0;
		let bd = Infinity;
		for (let i = 0; i < this.pts.length; i++) {
			const d = Math.hypot(this.pts[i][0] - p[0], this.pts[i][1] - p[1]);
			if (d < bd) {
				bd = d;
				best = this.s[i];
			}
		}
		return best;
	}
}

/**
 * A shuttle's place on its line at a time: it runs from stop to stop, waits at each, turns round
 * at the ends. `stops` are distances along the line; returns [distance, direction].
 */
function shuttle(stops, seconds, { speed, accel, dwell, layover }) {
	const legs = [];
	let cycle = 0;
	const run = (d) => {
		// Time to cover d, speeding up and slowing down at `accel`.
		const ramp = (speed * speed) / accel;
		return d >= ramp ? d / speed + speed / accel : 2 * Math.sqrt(d / accel);
	};
	const order = [...stops.keys(), ...[...stops.keys()].reverse().slice(1, -1)];
	for (let i = 0; i < order.length; i++) {
		const a = stops[order[i]];
		const b = stops[order[(i + 1) % order.length]];
		const end = order[i] === 0 || order[i] === stops.length - 1;
		const wait = end ? layover : dwell;
		legs.push({ a, b, wait, t0: cycle, run: run(Math.abs(b - a)) });
		cycle += wait + run(Math.abs(b - a));
	}
	const t = ((seconds % cycle) + cycle) % cycle;
	for (const leg of legs) {
		if (t > leg.t0 + leg.wait + leg.run) continue;
		const dir = Math.sign(leg.b - leg.a) || 1;
		const tt = t - leg.t0 - leg.wait;
		if (tt <= 0) return [leg.a, dir, true];
		const d = Math.abs(leg.b - leg.a);
		const ramp = (speed * speed) / accel;
		let x;
		if (d >= ramp) {
			const ta = speed / accel;
			if (tt < ta) x = 0.5 * accel * tt * tt;
			else if (tt > leg.run - ta) x = d - 0.5 * accel * (leg.run - tt) ** 2;
			else x = ramp / 2 + speed * (tt - ta);
		} else {
			const half = leg.run / 2;
			x = tt < half ? 0.5 * accel * tt * tt : d - 0.5 * accel * (leg.run - tt) ** 2;
		}
		return [leg.a + dir * x, dir, false];
	}
	return [stops[0], 1, true];
}

export class Trains {
	constructor(map, view) {
		this.view = view;
		this.trains = [];
		const station = (name, k) => map.stations.find((s) => s.k === k && s.n.includes(name));
		// Kalayang: Terminal 1, the railway station, Terminal 2, Terminal 3.
		const t1 = station('Terminal 1', 'l');
		const t3 = station('Terminal 3', 'l');
		const sky = t1 && t3 ? trackBetween(map.rails, 'l', [t1.x, t1.y], [t3.x, t3.y]) : null;
		if (sky && sky.length > 3) {
			this.sky = new Line(sky);
			this.skyStops = map.stations
				.filter((s) => s.k === 'l')
				.map((s) => this.sky.project([s.x, s.y]))
				.sort((a, b) => a - b);
		}
		// The airport train: from the station out along the line towards Batu Ceper and the city.
		const rail = map.stations.find((s) => s.k === 'r');
		const line = rail ? trackBetween(map.rails, 'r', [rail.x, rail.y], null) : null;
		if (line && line.length > 3) this.rail = new Line(line);
	}

	update(now) {
		const sec = now / 1000;
		const out = [];
		if (this.sky) {
			// Two sets, half a cycle apart.
			for (const offset of [0, 0.5]) {
				const opts = { speed: 12, accel: 0.8, dwell: 40, layover: 110 };
				const cycle = cycleOf(this.skyStops, opts);
				const [s, dir] = shuttle(this.skyStops, sec + offset * cycle, opts);
				out.push({ line: this.sky, s, dir, cars: 2, car: 11.8, wide: 2.9, lift: 7.5, colour: '#f7f8f6', stripe: '#1f8fc4', roof: '#dfe4e6' });
			}
		}
		if (this.rail) {
			// Every half hour each way: a train leaves the airport at :10 and :40 and one arrives at :02 and :32.
			const L = this.rail.length;
			const trip = L / 17 + 20;
			const m = (sec / 60) % 30;
			const leave = (m - 10 + 30) % 30;
			const arrive = (m - 2 + 30) % 30 - 30 + trip / 60;
			const len = 6 * 20.4;
			if (leave * 60 < trip) {
				const t = leave * 60;
				const s = Math.min(L + len, 0.5 * 0.5 * Math.min(t, 34) ** 2 + Math.max(0, t - 34) * 17);
				out.push({ line: this.rail, s: s + len / 2, dir: 1, cars: 6, car: 20.4, wide: 3.1, lift: 0, colour: '#f4f4f1', stripe: '#e2522b', roof: '#c9ced2' });
			} else if (leave >= 28.5 || leave * 60 < trip + 1) {
				// Standing at the platform before departure.
				out.push({ line: this.rail, s: len / 2, dir: 1, cars: 6, car: 20.4, wide: 3.1, lift: 0, colour: '#f4f4f1', stripe: '#e2522b', roof: '#c9ced2' });
			}
			if (arrive > 0 && arrive * 60 <= trip) {
				const left = arrive * 60; // seconds until the buffers
				const s = Math.max(0, left > 34 ? 0.5 * 0.5 * 34 * 34 + (left - 34) * 17 : 0.5 * 0.5 * left * left);
				out.push({ line: this.rail, s: s + len / 2 + 8, dir: -1, cars: 6, car: 20.4, wide: 3.1, lift: 0, colour: '#f4f4f1', stripe: '#e2522b', roof: '#c9ced2', track: 1 });
			}
		}
		this.trains = out;
	}

	draw(ctx, night) {
		const { view } = this;
		if (view.scale < 0.16) return;
		for (const t of this.trains) {
			const total = t.cars * t.car;
			for (let i = 0; i < t.cars; i++) {
				const s = t.s - total / 2 + t.car * (i + 0.5);
				if (s < 0 || s > t.line.length) continue;
				const [x, y, ang] = t.line.at(s);
				// The second track of the railway lies a few metres to one side.
				const off = t.track ? 4.6 : 0;
				const wx = x - Math.sin(ang) * off;
				const wy = y + Math.cos(ang) * off;
				const k = view.scale;
				if (t.lift) {
					const [gx, gy] = view.toScreen(wx + t.lift * 0.4, wy - t.lift * 0.35);
					ctx.save();
					ctx.translate(gx, gy);
					ctx.rotate(-ang);
					ctx.fillStyle = 'rgb(40 36 60 / 0.22)';
					ctx.fillRect((-t.car / 2) * k, (-t.wide / 2) * k, t.car * k, t.wide * k);
					ctx.restore();
				}
				const [sx, sy] = view.toScreen(wx, wy, t.lift);
				ctx.save();
				ctx.translate(sx, sy);
				ctx.rotate(-ang);
				const L = (t.car - 0.7) * k;
				const W = Math.max(2.2, t.wide * k);
				ctx.beginPath();
				ctx.roundRect(-L / 2, -W / 2, L, W, Math.min(W / 2, 1.2 * k + 0.6));
				ctx.fillStyle = t.colour;
				ctx.fill();
				ctx.strokeStyle = 'rgb(40 50 60 / 0.5)';
				ctx.lineWidth = 0.6;
				ctx.stroke();
				if (W > 3) {
					ctx.fillStyle = t.roof;
					ctx.fillRect(-L / 2 + W * 0.3, -W * 0.22, L - W * 0.6, W * 0.44);
					ctx.fillStyle = t.stripe;
					ctx.fillRect(-L / 2 + 0.5, -W / 2 + 0.3, L - 1, Math.max(0.8, W * 0.14));
					ctx.fillRect(-L / 2 + 0.5, W / 2 - 0.3 - Math.max(0.8, W * 0.14), L - 1, Math.max(0.8, W * 0.14));
				}
				ctx.restore();
			}
		}
	}

	drawLamps(ctx, night) {
		if (night < 0.15 || this.view.scale < 0.16) return;
		const { view } = this;
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		for (const t of this.trains) {
			const total = t.cars * t.car;
			const head = t.s + (t.dir * total) / 2;
			if (head < 0 || head > t.line.length) continue;
			const [x, y] = t.line.at(head);
			const [sx, sy] = view.toScreen(x, y, t.lift);
			const r = Math.max(5, 16 * view.scale);
			const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
			g.addColorStop(0, `rgb(255 244 210 / ${0.8 * night})`);
			g.addColorStop(1, 'rgb(255 244 210 / 0)');
			ctx.fillStyle = g;
			ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
			// Lit windows along the cars.
			for (let i = 0; i < t.cars; i++) {
				const s = t.s - total / 2 + t.car * (i + 0.5);
				if (s < 0 || s > t.line.length) continue;
				const [cx, cy] = t.line.at(s);
				const [px, py] = view.toScreen(cx, cy, t.lift);
				const rr = Math.max(3, t.car * 0.45 * view.scale);
				const gg = ctx.createRadialGradient(px, py, 0, px, py, rr);
				gg.addColorStop(0, `rgb(255 230 170 / ${0.5 * night})`);
				gg.addColorStop(1, 'rgb(255 230 170 / 0)');
				ctx.fillStyle = gg;
				ctx.fillRect(px - rr, py - rr, rr * 2, rr * 2);
			}
		}
		ctx.restore();
	}
}

function cycleOf(stops, { speed, accel, dwell, layover }) {
	const run = (d) => {
		const ramp = (speed * speed) / accel;
		return d >= ramp ? d / speed + speed / accel : 2 * Math.sqrt(d / accel);
	};
	let total = 2 * layover + 2 * (stops.length - 2) * dwell;
	for (let i = 0; i < stops.length - 1; i++) total += 2 * run(stops[i + 1] - stops[i]);
	return total;
}
