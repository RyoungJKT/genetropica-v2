// The modelled traffic: every rotation of the timetable flown down the approach, rolled out, taxied
// to a stand, turned round, pushed back, taxied out and flown away, with a tower keeping the
// runways to one aircraft at a time and the taxiing aircraft out of each other's way.
import { TYPES, typeSpec, AIRLINES } from './data.js';
import { KIND, Path, angleDiff } from './graph.js';
import { hashText, rotationsBetween } from './timetable.js';

const GLIDE = Math.tan((3 * Math.PI) / 180);
const V_APPROACH = 72; // m/s over the ground down the approach, about 140 kt
const V_TOUCH = 66;
const APPROACH_S = 135; // an arrival appears this long before it touches down
const TOUCHDOWN = 380; // metres past the threshold
const V_TAXI = 11.5;
const V_LANE = 7;
const V_STAND = 3.2;
const V_PUSH = 1.5;
const WARM_S = 22 * 60; // the model is run from this long ago when the page opens

const GROUND = new Set(['rollout', 'taxiin', 'pushback', 'startup', 'taxiout', 'holding', 'lineup']);

export class Sim {
	constructor(map, graph) {
		this.graph = graph;
		this.clip = map.meta.clip;
		this.time = 0;
		this.flow = -1; // +1 lands and departs towards +x (07s and 06), -1 towards -x (25s and 24)
		this.flights = new Map();
		this.spawned = new Set();
		this.rots = [];
		this.rotsAt = -Infinity;
		this.spawnAt = 0;
		this.log = [];
		this.counts = { landed: 0, departed: 0, goArounds: 0, ghosts: 0, noStand: 0, noRoute: 0 };

		this.stands = map.stands.map((s, i) => ({ ...s, i, free: new Set(s.path), by: null }));
		// How far each stand is from its neighbours, as a rough measure of how big an aircraft it takes.
		for (const s of this.stands) {
			const d = this.stands.filter((o) => o !== s).map((o) => Math.hypot(o.x - s.x, o.y - s.y));
			d.sort((a, b) => a - b);
			s.room = d[1] ?? d[0] ?? 80;
		}

		const nodeRunway = new Map();
		this.runways = map.runways.map((r, i) => {
			const len = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]);
			const ux = (r.b[0] - r.a[0]) / len;
			const uy = (r.b[1] - r.a[1]) / len;
			const nodes = r.nodes
				.map((n) => ({ n, t: (graph.x[n] - r.a[0]) * ux + (graph.y[n] - r.a[1]) * uy }))
				.sort((p, q) => p.t - q.t);
			for (const { n } of nodes) nodeRunway.set(n, i);
			const exits = nodes.filter(({ n }) => graph.hasKind(n, KIND.TAXI) || graph.hasKind(n, KIND.LANE));
			return { ...r, i, len, ux, uy, nodes, exits, users: new Map(), lastRoll: -Infinity };
		});
		this.nodeRunway = nodeRunway;
		const byRef = (ref) => this.runways.find((r) => r.ref === ref);
		this.south = byRef('07R/25L') || this.runways[this.runways.length - 1];
		this.north = byRef('07L/25R') || this.runways[0];
		this.outer = byRef('06/24') || this.north;
	}

	runwayName(rw, dir) {
		return dir > 0 ? rw.lo : rw.hi;
	}

	/** The designators in use, for the panel. */
	activeRunways() {
		const d = this.flow;
		return {
			landing: [this.runwayName(this.outer, d), this.runwayName(this.north, d), this.runwayName(this.south, d)],
			departing: [this.runwayName(this.north, d), this.runwayName(this.south, d)],
		};
	}

	note(text) {
		this.log.push({ t: this.time, text });
		if (this.log.length > 60) this.log.shift();
	}

	// ------------------------------------------------------------------ start

	/** Builds the airport as it should stand at `now`, by running the model up to it from a while before. */
	start(now) {
		const t0 = now - WARM_S * 1000;
		this.time = t0;
		this.flights.clear();
		this.spawned.clear();
		for (const s of this.stands) s.by = null;
		for (const r of this.runways) r.users.clear();
		this.#storeAircraft(t0);
		this.#refreshRotations(true);
		// Everything that landed before the model's clock starts is already on its stand.
		for (const rot of this.rots) {
			if (rot.sta + 60e3 < t0 && rot.std > t0) {
				this.spawned.add(rot.id);
				this.#park(rot);
			} else if (rot.std <= t0) this.spawned.add(rot.id);
		}
		const steps = Math.round(WARM_S / 0.5);
		for (let i = 0; i < steps; i++) this.step(0.5);
		this.time = now;
	}

	/** Aircraft in for maintenance on the hangar aprons: they stay all day. */
	#storeAircraft(t0) {
		const day = Math.floor((t0 + 7 * 3600e3) / 86400e3);
		const fleet = [['GIA', 'B738'], ['GIA', 'A333'], ['CTV', 'A320'], ['GIA', 'B738'], ['LNI', 'B739'], ['BTK', 'A320'], ['GIA', 'B77W'], ['SJY', 'B735'], ['CTV', 'AT76'], ['PAS', 'A320'], ['GIA', 'A332'], ['SJV', 'A320']];
		for (const s of this.stands) {
			if (s.zone !== 'MX') continue;
			const h = hashText(`mx${day}:${s.i}`);
			if (h % 100 > 40) continue;
			const [airline, type] = fleet[(h >>> 8) % fleet.length];
			const spec = TYPES[type];
			if (!this.#standFits(s, spec)) continue;
			const reg = `PK-${'GLCS'[h % 4]}${String.fromCharCode(65 + ((h >>> 12) % 26))}${String.fromCharCode(65 + ((h >>> 17) % 26))}`;
			const f = this.#flight({ id: `mx${s.i}`, airline, type, reg, zone: 'MX', arr: { fn: '', cs: reg }, dep: { fn: '', cs: reg }, from: '', to: '', sta: 0, std: Infinity, r1: 0, r2: 0, r3: 0 });
			f.phase = 'stored';
			this.#placeAtStand(f, s);
		}
	}

	#refreshRotations(force) {
		if (!force && this.time - this.rotsAt < 5 * 60e3) return;
		this.rotsAt = this.time;
		this.rots = rotationsBetween(this.time - 60e3, this.time + 3 * 3600e3);
	}

	#flight(rot) {
		const spec = typeSpec(rot.type) || TYPES.A320;
		const f = {
			id: rot.id,
			rot,
			airline: rot.airline,
			type: rot.type,
			reg: rot.reg,
			spec,
			half: Math.max(spec.len, spec.span) / 2,
			callsign: rot.arr.cs,
			fn: rot.arr.fn,
			leg: 'arr',
			phase: 'approach',
			x: 0,
			y: 0,
			alt: 0,
			hdg: 0,
			v: 0,
			s: 0,
			path: null,
			stand: null,
			rw: null,
			dir: this.flow,
			lights: 'off',
			seed: (hashText(rot.id) % 1000) / 1000,
			blocked: 0,
			ghost: 0,
			wait: 0,
			prio: this.time,
			model: true,
		};
		this.flights.set(f.id, f);
		return f;
	}

	// ------------------------------------------------------------------ stands

	#standFits(s, spec, self) {
		if (s.by && s.by !== self) return false;
		for (const o of this.stands) {
			if (o === s || !o.by || o.by === self) continue;
			const d = Math.hypot(o.x - s.x, o.y - s.y);
			if (d < (spec.span + o.by.spec.span) / 2 + 4.5) return false;
		}
		return true;
	}

	#allocate(rot, spec, self) {
		const wide = spec.span > 45;
		const order = (s) => hashText(`${rot.id}:${s.i}`);
		const zoneOf = rot.zone;
		const tiers = [
			(s) => s.zone === zoneOf && !s.remote && (!wide || s.room > 34),
			(s) => s.zone === zoneOf && (!wide || s.room > 30),
			(s) => s.zone === 'REMOTE' || (zoneOf === 'CARGO' && s.zone === 'T1' && s.remote),
			(s) => ['T1', 'T2', 'T3'].includes(s.zone) && s.remote,
			(s) => s.zone === zoneOf,
		];
		for (const tier of tiers) {
			const options = this.stands.filter((s) => tier(s) && this.#standFits(s, spec, self));
			if (options.length) {
				options.sort((a, b) => order(a) - order(b));
				return options[0];
			}
		}
		return null;
	}

	#placeAtStand(f, s) {
		s.by = f;
		f.stand = s;
		const back = f.spec.len / 2 - 1.5;
		f.x = s.x - Math.cos(s.hdg) * back;
		f.y = s.y - Math.sin(s.hdg) * back;
		f.hdg = s.hdg;
		f.alt = 0;
		f.v = 0;
		f.lights = 'off';
		f.path = null;
	}

	#park(rot) {
		const spec = typeSpec(rot.type) || TYPES.A320;
		const s = this.#allocate(rot, spec, null);
		if (!s) {
			this.counts.noStand++;
			return null;
		}
		const f = this.#flight(rot);
		f.phase = 'parked';
		this.#placeAtStand(f, s);
		return f;
	}

	// ------------------------------------------------------------------ arrivals

	#runwayFor(rot, arriving) {
		if (rot.side === 'S') return this.south;
		if (arriving) return rot.r1 < 0.32 ? this.outer : this.north;
		return this.north;
	}

	#spawnArrival(rot, opts = {}) {
		const spec = typeSpec(rot.type) || TYPES.A320;
		const rw = opts.rw || this.#runwayFor(rot, true);
		const dir = opts.dir || this.flow;
		const stand = this.#allocate(rot, spec, null);
		if (!stand) {
			this.counts.noStand++;
			this.note(`${rot.arr.cs} diverted: no stand free`);
			return null;
		}
		const f = this.#flight(rot);
		f.rw = rw;
		f.dir = dir;
		f.stand = stand;
		stand.by = f;
		f.tTouch = opts.tTouch ?? rot.sta;
		if (opts.live) f.live = opts.live;
		if (!this.#planArrival(f)) {
			stand.by = null;
			this.flights.delete(f.id);
			this.counts.noRoute++;
			this.note(`${rot.arr.cs}: no way from the runway to stand`);
			return null;
		}
		f.phase = 'approach';
		f.lights = 'air';
		this.#flyApproach(f);
		return f;
	}

	/** From touchdown to the stand: the roll along the centreline, an exit, and the taxi route. */
	#planArrival(f) {
		const { graph } = this;
		const rw = f.rw;
		const dir = f.dir;
		const ux = rw.ux * dir;
		const uy = rw.uy * dir;
		const thr = dir > 0 ? rw.a : rw.b;
		const td = [thr[0] + ux * TOUCHDOWN, thr[1] + uy * TOUCHDOWN];
		const heading = Math.atan2(uy, ux);
		const decel = f.spec.cls === 'wide' ? 1.55 : 1.85;
		const minRoll = TOUCHDOWN + (V_TOUCH * V_TOUCH - 14 * 14) / (2 * decel);
		const along = (e) => (dir > 0 ? e.t : rw.len - e.t);
		const exits = rw.exits.filter((e) => along(e) >= minRoll).sort((a, b) => along(a) - along(b));
		let best = null;
		for (const e of exits.slice(0, 5)) {
			const route = graph.route(e.n, f.stand.n, { heading, free: f.stand.free, runwayCost: 60 });
			if (!route || route.length < 2) continue;
			// Leaving the runway means the first step is not along it.
			if (this.nodeRunway.get(route[1]) === rw.i && graph.hasKind(route[1], KIND.RUNWAY) && !graph.hasKind(route[1], KIND.TAXI)) continue;
			const cost = route.cost + (along(e) - minRoll) * 0.6;
			if (!best || cost < best.cost) best = { route, cost, exit: e };
			if (best && e !== best.exit && along(e) - along(best.exit) > 900) break;
		}
		if (!best) {
			// No exit beyond the stopping distance: take the last one on the runway and make do.
			const all = rw.exits.slice().sort((a, b) => along(b) - along(a));
			for (const e of all.slice(0, 3)) {
				const route = graph.route(e.n, f.stand.n, { free: f.stand.free, maxTurn: 3.0 });
				if (route && route.length >= 2) {
					best = { route, exit: e };
					break;
				}
			}
		}
		if (!best) return false;
		const pts = [td, ...best.route.map((n) => graph.point(n))];
		f.path = new Path(pts);
		f.route = best.route;
		f.exitS = Math.hypot(pts[1][0] - td[0], pts[1][1] - td[1]);
		f.endS = f.path.length - (f.spec.len / 2 - 1.5);
		f.crossings = this.#crossings(f, best.route, rw);
		f.td = td;
		return true;
	}

	/** Where a route crosses a runway other than its own. */
	#crossings(f, route, own) {
		const out = [];
		for (let i = 1; i < route.length - 1; i++) {
			const r = this.nodeRunway.get(route[i]);
			if (r == null || r === own?.i) continue;
			if (out.length && out[out.length - 1].rw.i === r) continue;
			const p = this.graph.point(route[i]);
			out.push({ rw: this.runways[r], s: f.path.project(p[0], p[1]), state: 0 });
		}
		return out;
	}

	#flyApproach(f) {
		const tau = Math.max(0, (f.tTouch - this.time) / 1000);
		const rw = f.rw;
		const ux = rw.ux * f.dir;
		const uy = rw.uy * f.dir;
		const d = tau * V_APPROACH;
		f.x = f.td[0] - ux * d;
		f.y = f.td[1] - uy * d;
		// Three degrees down the glide path, eased onto the runway in the flare.
		f.alt = d * GLIDE * (1 - Math.exp(-d / 160));
		f.hdg = Math.atan2(uy, ux);
		f.v = V_APPROACH - (V_APPROACH - V_TOUCH) * Math.exp(-tau / 8);
		f.tau = tau;
	}

	// ------------------------------------------------------------------ departures

	#planDeparture(f) {
		const { graph } = this;
		const rot = f.rot;
		const rw = this.#runwayFor(rot, false);
		const dir = this.flow;
		const stand = f.stand;
		const along = (e) => (dir > 0 ? e.t : rw.len - e.t);
		const entries = rw.exits.filter((e) => along(e) <= 650).sort((a, b) => along(a) - along(b)).slice(0, 3);
		if (!entries.length) return false;
		const e0 = stand.path[0];
		const heading = Math.atan2(rw.uy * dir, rw.ux * dir);
		let plan = null;
		const consider = (route, away, entry) => {
			if (!route || route.length < 2) return;
			// The last step must come onto the runway, not along it from further up.
			const cost = route.cost + along(entry) * 2.5 + (away == null ? 400 : 0);
			if (!plan || cost < plan.cost) plan = { route, away, entry, cost };
		};
		if (stand.thru) {
			for (const entry of entries) consider(graph.route(stand.n, entry.n, { heading: stand.hdg, free: stand.free, runwayCost: 60 }), 'thru', entry);
		}
		if (!plan) {
			const sides = graph.neighbours(e0);
			for (const entry of entries) {
				for (const [m, ang] of sides) {
					// Pushed back towards m, the aircraft ends up facing from m to the stand's entry.
					const route = graph.route(e0, entry.n, { heading: ang + Math.PI, runwayCost: 60 });
					if (route && route[1] !== m) consider(route, m, entry);
				}
			}
			if (!plan) for (const entry of entries) consider(graph.route(e0, entry.n, { runwayCost: 60, maxTurn: 3.0 }), null, entry);
		}
		if (!plan) return false;

		f.rw = rw;
		f.dir = dir;
		const centre = [f.x, f.y];
		let start = centre;
		let between = [];
		if (plan.away !== 'thru') {
			// Back along the lead-in line, then tail first onto the taxilane, away from the way out.
			const line = stand.path.map((n) => graph.point(n));
			const pts = [centre];
			let skipped = 0;
			for (let i = line.length - 1; i >= 0; i--) {
				if (i < line.length - 1) skipped += Math.hypot(line[i][0] - line[i + 1][0], line[i][1] - line[i + 1][1]);
				if (skipped > f.spec.len / 2 + 1 || i === 0) pts.push(line[i]);
			}
			let need = f.spec.len / 2 + 24;
			let at = e0;
			let came = stand.path[1];
			let next = plan.away ?? plan.route[1];
			const walked = [];
			while (need > 0 && next != null) {
				const a = graph.point(at);
				const b = graph.point(next);
				const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
				if (seg >= need) {
					pts.push([a[0] + ((b[0] - a[0]) * need) / seg, a[1] + ((b[1] - a[1]) * need) / seg]);
					need = 0;
					break;
				}
				pts.push(b);
				walked.push(next);
				need -= seg;
				// Carry on as straight as the pavement allows.
				const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
				const options = graph.neighbours(next).filter(([n]) => n !== at && n !== came);
				options.sort((p, q) => angleDiff(p[1], ang) - angleDiff(q[1], ang));
				came = at;
				at = next;
				next = options.length && angleDiff(options[0][1], ang) < 1.0 ? options[0][0] : null;
			}
			f.push = new Path(pts, { radius: 30 });
			start = pts[pts.length - 1];
			between = plan.away == null ? [] : walked.reverse().map((n) => graph.point(n));
			f.pushPivot = plan.away == null;
		} else {
			f.push = null;
		}
		const entryPoint = graph.point(plan.entry.n);
		const lineUp = [entryPoint[0] + rw.ux * dir * 95, entryPoint[1] + rw.uy * dir * 95];
		let routePts = plan.route.map((n) => graph.point(n));
		if (plan.away === 'thru') routePts = [centre, ...routePts.slice(1)];
		else if (plan.away == null) routePts = [start, ...routePts.slice(1)];
		else routePts = [start, ...between, ...routePts];
		f.out = new Path([...routePts, lineUp]);
		f.outRoute = plan.route;
		const entryS = f.out.project(entryPoint[0], entryPoint[1]);
		f.holdS = Math.max(0, entryS - 78 - f.spec.len / 2);
		f.lineS = f.out.length - 2;
		f.rollFrom = lineUp;
		f.rollHdg = heading;
		const saved = f.path;
		f.path = f.out;
		f.outCrossings = this.#crossings(f, plan.route.slice(0, -1), rw);
		f.path = saved;
		return true;
	}

	// ------------------------------------------------------------------ tower

	#nextArrival(rw) {
		let tau = Infinity;
		for (const f of this.flights.values()) if (f.phase === 'approach' && f.rw === rw && f.tau < tau) tau = f.tau;
		return tau;
	}

	/** Line up and wait: allowed behind an arrival that has landed and is rolling out, not behind anything else. */
	#mayLineUp(rw) {
		for (const [id, kind] of rw.users) {
			if (kind !== 'arr' || this.flights.get(id)?.phase !== 'rollout') return false;
		}
		return this.#nextArrival(rw) > (rw.users.size ? 112 : 92) && this.time - rw.lastRoll > 65e3;
	}

	#landingRoll(rw, self) {
		for (const [id, kind] of rw.users) if (id !== self.id && kind === 'arr') return true;
		return false;
	}

	#mayCross(rw) {
		for (const kind of rw.users.values()) if (kind !== 'cross') return false;
		return this.#nextArrival(rw) > 68;
	}

	// ------------------------------------------------------------------ taxiing

	/** Whether g sits in the stretch of path that f is about to cover. */
	#ahead(f, g) {
		const path = f.path;
		if (!path) return false;
		const d = Math.hypot(g.x - f.x, g.y - f.y);
		const look = 50 + f.v * 5.5 + f.spec.len / 2;
		if (d > look + g.half + 20) return false;
		const reach = g.half * 0.75 + f.spec.span * 0.32 + 7;
		const from = f.s + (f.reverse ? 4 : f.spec.len * 0.3);
		for (let s = from; s <= f.s + look; s += 9) {
			if (s > path.length) break;
			const p = path.at(s);
			if (Math.hypot(p.x - g.x, p.y - g.y) < reach) {
				path.at(f.s);
				return true;
			}
		}
		path.at(f.s);
		return false;
	}

	#blocker(f) {
		if (f.ghost > 0) return null;
		for (const g of this.flights.values()) {
			if (g === f || !GROUND.has(g.phase)) continue;
			if (g.phase === 'rollout' && g.s < g.exitS) continue; // still on its runway: the tower's business
			if (!this.#ahead(f, g)) continue;
			if (g.path && this.#ahead(g, f)) {
				// Each is in the other's way. A pushback cannot stop for taxiing traffic, so it has the way;
				// between two taxiing aircraft the one that has been moving longer goes.
				const pushing = (a) => a.phase === 'pushback';
				if (pushing(f) && !pushing(g)) continue;
				if (!pushing(g) && g.phase !== 'startup' && g.phase !== 'holding' && f.prio < g.prio) continue;
			}
			return g;
		}
		return null;
	}

	/** Whether the line of aircraft f is waiting in leads back to f, or to someone stopped for no reason. */
	#knotted(f) {
		let g = f.blockedBy;
		for (let i = 0; i < 8 && g; i++) {
			if (g === f) return true;
			if (!g.blockedBy) {
				const waiting = g.phase === 'holding' || g.phase === 'startup' || g.phase === 'pushback' || g.phase === 'lineup' || g.crossWait;
				return !waiting && g.v < 0.3;
			}
			g = g.blockedBy;
		}
		return true;
	}

	/** Moves f along its path towards a speed, stopping for `stopS` and for traffic. */
	#drive(f, dt, cruise, stopS) {
		const path = f.path;
		let target = Math.min(cruise, path.limit(f.s));
		const end = stopS ?? path.length;
		const room = end - f.s;
		target = Math.min(target, Math.sqrt(Math.max(0, 2 * 0.8 * room)));
		const blocker = this.#blocker(f);
		f.blockedBy = blocker;
		if (blocker) {
			target = 0;
			// A queue behind someone with good reason to wait is just a queue. Only a knot, where the
			// aircraft at the head of the line is itself waiting on one of those behind it, gets cut.
			if (this.#knotted(f)) f.blocked += dt;
			if (f.blocked > 45) {
				f.ghost = 25;
				f.blocked = 0;
				this.counts.ghosts++;
				this.note(`${f.callsign} (${f.phase}) slipped past ${blocker.callsign} (${blocker.phase})`);
			}
		} else f.blocked = Math.max(0, f.blocked - dt * 2);
		if (f.ghost > 0) f.ghost -= dt;
		if (f.v < target) f.v = Math.min(target, f.v + 0.75 * dt);
		else f.v = Math.max(target, f.v - (blocker ? 1.7 : 1.3) * dt);
		f.s = Math.min(end, f.s + f.v * dt);
		const p = path.at(f.s);
		f.x = p.x;
		f.y = p.y;
		const h = path.heading(f.s, f.spec.len * 0.3);
		f.hdg = f.reverse ? h + Math.PI : h;
		return room <= 0.6 && f.v < 0.4;
	}

	/** Runway crossings on the way: hold short until the tower lets us over. Returns where to stop, if anywhere. */
	#crossingStop(f, list) {
		if (!list) return null;
		for (const c of list) {
			if (c.state === 2) continue;
			const holdAt = c.s - 72 - f.spec.len / 2;
			if (c.state === 0) {
				if (f.s < holdAt - 140) return null;
				if (this.#mayCross(c.rw)) {
					c.state = 1;
					c.rw.users.set(f.id, 'cross');
					f.crossWait = false;
				} else {
					f.crossWait = true;
					return Math.max(f.s, holdAt);
				}
			}
			if (c.state === 1 && f.s > c.s + 50 + f.spec.len / 2) {
				c.state = 2;
				c.rw.users.delete(f.id);
				continue;
			}
			return null;
		}
		return null;
	}

	// ------------------------------------------------------------------ step

	step(dt) {
		this.time += dt * 1000;
		if (this.time >= this.spawnAt) {
			this.spawnAt = this.time + 1000;
			this.#refreshRotations(false);
			for (const rot of this.rots) {
				if (this.spawned.has(rot.id)) continue;
				const lead = rot.sta - this.time;
				if (lead > APPROACH_S * 1000) break;
				this.spawned.add(rot.id);
				if (lead > 20e3) this.#spawnArrival(rot);
				else if (rot.std > this.time) this.#park(rot);
			}
		}
		for (const f of this.flights.values()) this.#update(f, dt);
	}

	#update(f, dt) {
		const now = this.time;
		switch (f.phase) {
			case 'approach': {
				this.#flyApproach(f);
				const rw = f.rw;
				// From 40 seconds out the runway is this arrival's: nothing new may line up or cross.
				if (f.tau < 40 && !rw.users.has(f.id)) rw.users.set(f.id, 'arr');
				if (f.tau < 11 && !f.committed) {
					// Over the fence. If something is still on the runway, go around.
					if (rw.users.size > 1) {
						rw.users.delete(f.id);
						this.#goAround(f);
						break;
					}
					f.committed = true;
				}
				if (f.tau <= 0) {
					f.phase = 'rollout';
					f.s = 0;
					f.v = V_TOUCH;
					f.alt = 0;
					f.lights = 'runway';
					f.prio = now;
					this.counts.landed++;
				}
				break;
			}
			case 'rollout': {
				const decel = f.spec.cls === 'wide' ? 1.55 : 1.85;
				if (f.v > 20) f.v = Math.max(20, f.v - decel * dt);
				const limit = f.path.limit(f.s, 1.6);
				if (f.v > limit) f.v = Math.max(limit, f.v - 2.2 * dt);
				f.s += f.v * dt;
				const p = f.path.at(f.s);
				f.x = p.x;
				f.y = p.y;
				f.hdg = f.path.heading(f.s, f.spec.len * 0.3);
				if (f.s > f.exitS + 55 + f.spec.len / 2) {
					f.rw.users.delete(f.id);
					f.phase = 'taxiin';
					f.lights = 'taxi';
				}
				break;
			}
			case 'taxiin': {
				const left = f.endS - f.s;
				const cruise = left < 70 ? V_STAND : left < 260 ? V_LANE : V_TAXI;
				const stop = this.#crossingStop(f, f.crossings);
				const done = this.#drive(f, dt, cruise, stop ?? f.endS);
				if (done && stop == null) {
					f.phase = 'parked';
					f.lights = 'off';
					f.path = null;
					f.onBlock = now;
					f.x = f.stand.x - Math.cos(f.stand.hdg) * (f.spec.len / 2 - 1.5);
					f.y = f.stand.y - Math.sin(f.stand.hdg) * (f.spec.len / 2 - 1.5);
					f.hdg = f.stand.hdg;
				}
				break;
			}
			case 'parked': {
				const rot = f.rot;
				if (f.leg === 'arr' && now > rot.std - 40 * 60e3 && now > (f.onBlock ?? 0) + 4 * 60e3) {
					f.leg = 'dep';
					f.callsign = rot.dep.cs;
					f.fn = rot.dep.fn;
				}
				if (now >= rot.std && now >= (f.onBlock ?? 0) + 6 * 60e3) {
					f.wait -= dt;
					if (f.wait > 0) break;
					f.leg = 'dep';
					f.callsign = rot.dep.cs;
					f.fn = rot.dep.fn;
					if (!this.#planDeparture(f)) {
						f.wait = 60;
						this.counts.noRoute++;
						break;
					}
					f.prio = now;
					if (f.push) {
						// Nothing may be coming along the taxilane behind.
						f.path = f.push;
						f.s = 0;
						f.reverse = true;
						const busy = [...this.flights.values()].some((g) => g !== f && GROUND.has(g.phase) && g.v > 0.5 && Math.hypot(g.x - f.x, g.y - f.y) < 190 && (this.#ahead(f, g) || this.#ahead(g, f)));
						if (busy) {
							f.path = null;
							f.reverse = false;
							f.wait = 12;
							break;
						}
						f.phase = 'pushback';
						f.lights = 'taxi';
					} else {
						f.path = f.out;
						f.s = 0;
						f.reverse = false;
						f.phase = 'taxiout';
						f.lights = 'taxi';
						f.stand.by = null;
					}
				}
				break;
			}
			case 'pushback': {
				const done = this.#drive(f, dt, V_PUSH, f.path.length);
				if (f.s > f.spec.len * 0.8 && f.stand.by === f) f.stand.by = null;
				if (done || f.s >= f.path.length - 0.5) {
					f.phase = 'startup';
					f.wait = 55 + f.rot.r2 * 40;
					f.v = 0;
					f.stand.by = f.stand.by === f ? null : f.stand.by;
				}
				break;
			}
			case 'startup': {
				f.wait -= dt;
				if (f.wait <= 0) {
					f.reverse = false;
					f.path = f.out;
					f.s = 0;
					f.phase = 'taxiout';
					if (f.pushPivot) f.hdgEase = 6;
				}
				break;
			}
			case 'taxiout':
			case 'holding': {
				const rw = f.rw;
				let stop = this.#crossingStop(f, f.outCrossings);
				if (stop == null && !f.cleared) {
					if (f.s > f.holdS - 150) {
						if (this.#mayLineUp(rw) && f.s > f.holdS - 60) {
							f.cleared = true;
							rw.users.set(f.id, 'dep');
						} else stop = f.holdS;
					}
				}
				const near = f.s > f.holdS - 260;
				const before = f.hdg;
				this.#drive(f, dt, f.cleared ? 7.5 : near ? V_LANE + 2 : f.s < 90 ? V_LANE : V_TAXI, stop ?? (f.cleared ? f.lineS : f.holdS));
				if (f.hdgEase > 0) {
					// Turned on the spot after a pushback with nowhere to swing the tail: ease round.
					f.hdgEase -= dt;
					let d = f.hdg - before;
					while (d > Math.PI) d -= 2 * Math.PI;
					while (d < -Math.PI) d += 2 * Math.PI;
					f.hdg = before + Math.max(-0.5 * dt, Math.min(0.5 * dt, d));
				}
				f.phase = !f.cleared && f.v < 0.3 && f.s >= f.holdS - 4 ? 'holding' : 'taxiout';
				if (f.cleared && f.s >= f.lineS - 1) {
					f.phase = 'lineup';
					f.wait = 4;
					f.lights = 'runway';
				}
				break;
			}
			case 'lineup': {
				f.wait -= dt;
				let d = f.rollHdg - f.hdg;
				while (d > Math.PI) d -= 2 * Math.PI;
				while (d < -Math.PI) d += 2 * Math.PI;
				f.hdg += d * Math.min(1, dt * 1.5);
				if (f.wait <= 0 && this.#landingRoll(f.rw, f)) f.wait = 1; // the arrival ahead has not vacated yet
				if (f.wait <= 0) {
					f.phase = 'roll';
					f.hdg = f.rollHdg;
					f.rw.lastRoll = now;
					f.path = null;
					f.vr = f.spec.cls === 'wide' ? 82 : f.spec.cls === 'prop' ? 58 : 74;
					f.turn = (f.rot.r3 - 0.5) * 0.7;
				}
				break;
			}
			case 'roll': {
				const acc = f.spec.cls === 'wide' ? 1.75 : 2.15;
				f.v += acc * dt;
				f.x += Math.cos(f.hdg) * f.v * dt;
				f.y += Math.sin(f.hdg) * f.v * dt;
				if (f.v >= f.vr) {
					// Airborne: the runway is free for whoever is next.
					f.phase = 'climb';
					f.vs = 0;
					f.lights = 'air';
					f.rw.users.delete(f.id);
					this.counts.departed++;
				}
				break;
			}
			case 'goaround':
			case 'climb': {
				f.v = Math.min(98, f.v + 0.9 * dt);
				f.vs = Math.min(f.phase === 'goaround' ? 11 : 14.5, f.vs + 3.2 * dt);
				f.alt += f.vs * dt;
				if (f.alt > 240 && f.turn) {
					const step = Math.sign(f.turn) * Math.min(Math.abs(f.turn), 0.022 * dt);
					f.hdg += step;
					f.turn -= step;
				}
				f.x += Math.cos(f.hdg) * f.v * dt;
				f.y += Math.sin(f.hdg) * f.v * dt;
				const rw = f.rw;
				if (rw && rw.users.has(f.id)) {
					const t = (f.x - rw.a[0]) * rw.ux + (f.y - rw.a[1]) * rw.uy;
					if (f.alt > 90 || t < -50 || t > rw.len + 50) rw.users.delete(f.id);
				}
				const far = Math.hypot(f.x - this.clip[0], f.y - this.clip[1]);
				if (far > 10500 || f.alt > 2400) {
					if (rw) rw.users.delete(f.id);
					this.flights.delete(f.id);
					if (f.phase === 'goaround') {
						// Round the pattern and back onto the approach in a few minutes.
						f.rot.sta = now + (5.5 + f.rot.r2 * 2) * 60e3;
						if (f.rot.std < f.rot.sta + 40 * 60e3) f.rot.std = f.rot.sta + 40 * 60e3;
						this.spawned.delete(f.rot.id);
						if (!this.rots.includes(f.rot)) this.rots.push(f.rot);
						this.rots.sort((a, b) => a.sta - b.sta);
					}
				}
				break;
			}
			default:
				break;
		}
	}

	#goAround(f) {
		f.phase = 'goaround';
		f.vs = 0;
		f.turn = (f.rot.r3 < 0.5 ? -1 : 1) * 0.5;
		f.lights = 'air';
		f.path = null;
		if (f.stand && f.stand.by === f) f.stand.by = null;
		f.stand = null;
		this.counts.goArounds++;
		this.note(`${f.callsign} going around, runway ${this.runwayName(f.rw, f.dir)} occupied`);
	}

	// ------------------------------------------------------------------ live hand-over

	/**
	 * Takes over a real aircraft that the receivers have lost on short final: it lands where it was
	 * heading and the model carries it to a stand.
	 */
	adopt(live, rw, dir, tauSeconds) {
		const id = `live-${live.hex}-${Math.round(this.time / 60e3)}`;
		const airline = live.airline in AIRLINES ? live.airline : live.airline || 'ZZZ';
		const zone = AIRLINES[airline]?.zone || 'T3';
		const tTouch = this.time + tauSeconds * 1000;
		const rot = {
			id,
			airline,
			type: live.type,
			reg: live.reg || '',
			zone,
			side: rw === this.south ? 'S' : 'N',
			sta: tTouch,
			std: tTouch + 55 * 60e3,
			from: '',
			to: '',
			arr: { fn: live.callsign, cs: live.callsign },
			dep: { fn: live.callsign, cs: live.callsign },
			r1: 0.9,
			r2: 0.5,
			r3: 0.5,
			adopted: true,
		};
		// Modelled arrivals close behind or ahead on the same runway make room.
		for (const g of this.flights.values()) {
			if (g.phase !== 'approach' || g.rw !== rw) continue;
			if (Math.abs(g.tTouch - tTouch) < 110e3) {
				if (g.tau > 50) g.tTouch = tTouch + 130e3;
				else this.#goAround(g);
			}
		}
		this.spawned.add(id);
		return this.#spawnArrival(rot, { rw, dir, tTouch, live: 'handover' });
	}

	// ------------------------------------------------------------------ for the panel

	describe(f) {
		const rwName = f.rw ? this.runwayName(f.rw, f.dir) : '';
		const gate = f.stand ? standName(f.stand) : '';
		switch (f.phase) {
			case 'approach':
				return f.tau > 60 ? `On approach, runway ${rwName}` : `Short final, runway ${rwName}`;
			case 'rollout':
				return `Landed on ${rwName}`;
			case 'taxiin':
				return f.blocked > 2 ? `Holding for traffic, bound for ${gate}` : `Taxiing to ${gate}`;
			case 'parked':
				return f.leg === 'arr' ? `Arrived at ${gate}` : `At ${gate}`;
			case 'stored':
				return 'In for maintenance at GMF AeroAsia';
			case 'pushback':
				return `Pushing back from ${gate}`;
			case 'startup':
				return 'Starting engines';
			case 'taxiout':
				return f.blocked > 2 ? `Holding for traffic, bound for runway ${rwName}` : `Taxiing to runway ${rwName}`;
			case 'holding':
				return `Holding short of runway ${rwName}`;
			case 'lineup':
				return `Lined up on ${rwName}`;
			case 'roll':
				return `Taking off from ${rwName}`;
			case 'climb':
				return `Departed from ${rwName}`;
			case 'goaround':
				return `Going around from ${rwName}`;
			default:
				return '';
		}
	}
}

export function standName(s) {
	const zone = { T1: 'Terminal 1', T2: 'Terminal 2', T3: 'Terminal 3', CARGO: 'the cargo apron', MX: 'the GMF apron', REMOTE: 'a remote stand' }[s.zone] || 'a stand';
	if (s.ref) return `stand ${s.ref}, ${zone}`;
	if (s.gate && !s.remote) return `gate ${s.gate}, ${zone}`;
	if (s.remote && s.zone.startsWith('T')) return `a remote stand at ${zone}`;
	return zone;
}
