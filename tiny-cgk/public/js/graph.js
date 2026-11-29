// The airport's pavement as a graph (every node of a runway, taxiway or stand line), the router
// that finds a way across it, and the smoothed paths aircraft are driven along.

export const KIND = { TAXI: 0, RUNWAY: 1, STAND: 2, LANE: 3 };

function angleDiff(a, b) {
	let d = a - b;
	while (d > Math.PI) d -= 2 * Math.PI;
	while (d < -Math.PI) d += 2 * Math.PI;
	return Math.abs(d);
}

class Heap {
	constructor() {
		this.keys = [];
		this.vals = [];
	}
	get size() {
		return this.keys.length;
	}
	push(key, val) {
		const { keys, vals } = this;
		let i = keys.length;
		keys.push(key);
		vals.push(val);
		while (i > 0) {
			const p = (i - 1) >> 1;
			if (keys[p] <= key) break;
			keys[i] = keys[p];
			vals[i] = vals[p];
			i = p;
		}
		keys[i] = key;
		vals[i] = val;
	}
	pop() {
		const { keys, vals } = this;
		const top = vals[0];
		const key = keys.pop();
		const val = vals.pop();
		const n = keys.length;
		if (n > 0) {
			let i = 0;
			for (;;) {
				let c = 2 * i + 1;
				if (c >= n) break;
				if (c + 1 < n && keys[c + 1] < keys[c]) c++;
				if (keys[c] >= key) break;
				keys[i] = keys[c];
				vals[i] = vals[c];
				i = c;
			}
			keys[i] = key;
			vals[i] = val;
		}
		return top;
	}
}

export class TaxiGraph {
	constructor(g) {
		const n = g.nodes.length / 2;
		this.n = n;
		this.x = new Float32Array(n);
		this.y = new Float32Array(n);
		for (let i = 0; i < n; i++) {
			this.x[i] = g.nodes[i * 2] / 10;
			this.y[i] = g.nodes[i * 2 + 1] / 10;
		}
		const E = g.edges.length / 3;
		this.E = E;
		// Directed edge d = 2e (a→b) or 2e+1 (b→a).
		this.from = new Int32Array(E * 2);
		this.to = new Int32Array(E * 2);
		this.len = new Float32Array(E * 2);
		this.ang = new Float32Array(E * 2);
		this.kind = new Uint8Array(E * 2);
		this.out = Array.from({ length: n }, () => []);
		this.kinds = new Uint8Array(n); // bit per kind of edge that touches the node
		for (let e = 0; e < E; e++) {
			const a = g.edges[e * 3];
			const b = g.edges[e * 3 + 1];
			const k = g.edges[e * 3 + 2];
			const len = Math.hypot(this.x[b] - this.x[a], this.y[b] - this.y[a]);
			const ang = Math.atan2(this.y[b] - this.y[a], this.x[b] - this.x[a]);
			this.from[2 * e] = a;
			this.to[2 * e] = b;
			this.from[2 * e + 1] = b;
			this.to[2 * e + 1] = a;
			this.len[2 * e] = this.len[2 * e + 1] = len;
			this.ang[2 * e] = ang;
			this.ang[2 * e + 1] = ang + Math.PI;
			this.kind[2 * e] = this.kind[2 * e + 1] = k;
			this.out[a].push(2 * e);
			this.out[b].push(2 * e + 1);
			this.kinds[a] |= 1 << k;
			this.kinds[b] |= 1 << k;
		}
		this.holds = new Set(g.holds);
		this.dist = new Float64Array(E * 2);
		this.prev = new Int32Array(E * 2);
	}

	point(n) {
		return [this.x[n], this.y[n]];
	}

	hasKind(n, k) {
		return (this.kinds[n] & (1 << k)) !== 0;
	}

	/**
	 * The cheapest way from one node to another as a list of nodes, or null.
	 * Aircraft do not turn on the spot, so the search runs over directed edges and refuses sharp turns.
	 *   heading   the way the aircraft faces at the start (radians), if that matters
	 *   free      nodes of the stand lines that may be used (one's own stand); other stands cost dearly
	 *   avoidRunways  true makes runway edges all but forbidden
	 */
	route(start, goal, { heading = null, free = null, maxTurn = 2.0, runwayCost = 8 } = {}) {
		if (start === goal) return [start];
		const { dist, prev, from, to, len, ang, kind, out } = this;
		dist.fill(Infinity);
		const heap = new Heap();
		const cost = (d) => {
			const k = kind[d];
			if (k === KIND.TAXI) return len[d];
			if (k === KIND.LANE) return len[d] * 1.25;
			if (k === KIND.RUNWAY) return len[d] * runwayCost;
			return free && free.has(from[d]) && free.has(to[d]) ? len[d] : len[d] * 40 + 150;
		};
		for (const d of out[start]) {
			if (heading != null && angleDiff(ang[d], heading) > 1.92) continue;
			dist[d] = cost(d);
			prev[d] = -1;
			heap.push(dist[d], d);
		}
		let end = -1;
		while (heap.size) {
			const d = heap.pop();
			const at = to[d];
			if (at === goal) {
				end = d;
				break;
			}
			const base = dist[d];
			for (const e of out[at]) {
				if (to[e] === from[d]) continue;
				const turn = angleDiff(ang[e], ang[d]);
				if (turn > maxTurn) continue;
				const c = base + cost(e) + turn * 12;
				if (c < dist[e]) {
					dist[e] = c;
					prev[e] = d;
					heap.push(c, e);
				}
			}
		}
		if (end < 0) return null;
		const nodes = [to[end]];
		for (let d = end; d >= 0; d = prev[d]) nodes.push(from[d]);
		nodes.reverse();
		nodes.cost = dist[end];
		return nodes;
	}

	/** Nodes one edge away from `n`, not along stand lines: [node, angle of the edge]. */
	neighbours(n, kinds = [KIND.TAXI, KIND.LANE]) {
		return this.out[n].filter((d) => kinds.includes(this.kind[d])).map((d) => [this.to[d], this.ang[d]]);
	}
}

/**
 * A line to drive along: corners rounded, with the distance to every point, and the speed each
 * point may be taken at.
 */
export class Path {
	constructor(points, { radius = 24 } = {}) {
		const pts = [];
		const n = points.length;
		for (let i = 0; i < n; i++) {
			const p = points[i];
			if (i === 0 || i === n - 1) {
				pts.push(p);
				continue;
			}
			const a = points[i - 1];
			const b = points[i + 1];
			const la = Math.hypot(p[0] - a[0], p[1] - a[1]);
			const lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
			if (la < 0.01 || lb < 0.01) continue;
			const turn = angleDiff(Math.atan2(b[1] - p[1], b[0] - p[0]), Math.atan2(p[1] - a[1], p[0] - a[0]));
			if (turn < 0.3) {
				pts.push(p);
				continue;
			}
			// A fillet: leave the corner early, rejoin late, through a quadratic curve.
			const r = Math.min(radius * Math.min(1.6, turn), la * 0.48, lb * 0.48);
			const p0 = [p[0] - ((p[0] - a[0]) / la) * r, p[1] - ((p[1] - a[1]) / la) * r];
			const p2 = [p[0] + ((b[0] - p[0]) / lb) * r, p[1] + ((b[1] - p[1]) / lb) * r];
			const steps = Math.max(3, Math.ceil(turn * 5));
			for (let k = 0; k <= steps; k++) {
				const t = k / steps;
				const u = 1 - t;
				pts.push([u * u * p0[0] + 2 * u * t * p[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p[1] + t * t * p2[1]]);
			}
		}
		this.pts = pts;
		this.s = new Float32Array(pts.length);
		for (let i = 1; i < pts.length; i++) this.s[i] = this.s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
		this.length = this.s[pts.length - 1] || 0;
		// The speed each point allows: the tighter the bend there, the slower.
		this.vmax = new Float32Array(pts.length).fill(99);
		for (let i = 1; i < pts.length - 1; i++) {
			const a = pts[i - 1];
			const p = pts[i];
			const b = pts[i + 1];
			const turn = angleDiff(Math.atan2(b[1] - p[1], b[0] - p[0]), Math.atan2(p[1] - a[1], p[0] - a[0]));
			const span = (this.s[i + 1] - this.s[i - 1]) / 2;
			const curvature = turn / Math.max(1, span); // radians per metre
			if (curvature > 0.002) this.vmax[i] = Math.max(3.5, Math.min(99, Math.sqrt(1.1 / curvature)));
		}
		this.i = 0; // a cursor: paths are followed forwards, so lookups start where the last one ended
	}

	#seek(s) {
		const { s: S } = this;
		let i = this.i;
		if (i >= S.length - 1) i = S.length - 2;
		if (i < 0) i = 0;
		while (i > 0 && S[i] > s) i--;
		while (i < S.length - 2 && S[i + 1] < s) i++;
		this.i = i;
		return i;
	}

	/** The point and direction at a distance along the path. */
	at(s) {
		const { pts, s: S } = this;
		if (pts.length < 2) return { x: pts[0][0], y: pts[0][1], ang: 0 };
		const c = Math.max(0, Math.min(this.length, s));
		const i = this.#seek(c);
		const a = pts[i];
		const b = pts[i + 1];
		const seg = S[i + 1] - S[i] || 1;
		const t = (c - S[i]) / seg;
		return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, ang: Math.atan2(b[1] - a[1], b[0] - a[0]) };
	}

	/** A direction that looks a little behind and ahead, so that turns are flown, not snapped. */
	heading(s, reach = 9) {
		const a = this.at(Math.max(0, s - reach * 0.6));
		const b = this.at(Math.min(this.length, s + reach));
		this.at(s);
		if (Math.hypot(b.x - a.x, b.y - a.y) < 0.5) return this.at(s).ang;
		return Math.atan2(b.y - a.y, b.x - a.x);
	}

	/** The speed allowed at s so that every bend ahead can still be slowed for at `brake` m/s². */
	limit(s, brake = 0.9, reach = 220) {
		const { s: S, vmax } = this;
		let i = this.#seek(s);
		let v = 99;
		for (let j = i + 1; j < S.length && S[j] - s < reach; j++) {
			if (vmax[j] >= 99) continue;
			const d = Math.max(0, S[j] - s);
			v = Math.min(v, Math.sqrt(vmax[j] * vmax[j] + 2 * brake * d));
		}
		return v;
	}

	/** The distance along the path of the point nearest to (x, y). */
	project(x, y) {
		const { pts, s: S } = this;
		let best = Infinity;
		let at = 0;
		for (let i = 0; i < pts.length - 1; i++) {
			const a = pts[i];
			const b = pts[i + 1];
			const dx = b[0] - a[0];
			const dy = b[1] - a[1];
			const d2 = dx * dx + dy * dy || 1;
			const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / d2));
			const d = Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y);
			if (d < best) {
				best = d;
				at = S[i] + Math.sqrt(d2) * t;
			}
		}
		return at;
	}
}

export { angleDiff };
