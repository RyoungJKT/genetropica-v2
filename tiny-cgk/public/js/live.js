// Real aircraft, from the ADS-B receivers of adsb.fi (through this site's own /api/aircraft).
// Between reports each aircraft is carried along its last known track, and a new report is eased in
// rather than jumped to.
import { AIRLINES, TYPES, typeSpec } from './data.js';

const FT = 0.3048;
const KT = 0.514444;
const FIELD_FT = 34;
const POLL_MS = 5000;

export class LiveFeed {
	constructor(meta, url = 'api/aircraft') {
		this.url = url;
		this.lat0 = meta.lat0;
		this.lon0 = meta.lon0;
		this.rot = (meta.rot * Math.PI) / 180;
		this.cos0 = Math.cos((meta.lat0 * Math.PI) / 180);
		this.aircraft = new Map();
		this.handed = new Map(); // hex → time the model took the aircraft over
		this.state = 'connecting';
		this.source = '';
		this.lastOk = 0;
		this.qnh = 1013;
		this.failures = 0;
		this.onupdate = null;
	}

	project(lat, lon) {
		const e = (lon - this.lon0) * this.cos0 * 111320;
		const n = (lat - this.lat0) * 110574;
		const c = Math.cos(this.rot);
		const s = Math.sin(this.rot);
		return [e * c + n * s, -e * s + n * c];
	}

	/** A true track in degrees as an angle in the map's frame. */
	angle(track) {
		return ((90 - track) * Math.PI) / 180 - this.rot;
	}

	start() {
		const tick = async () => {
			try {
				await this.poll();
			} catch {
				this.failures++;
				this.state = this.lastOk ? 'stale' : 'offline';
			}
			// When there is no server behind the page (a static copy), stop asking after a few tries.
			if (this.state === 'offline' && this.failures >= 3) return;
			this.timer = setTimeout(tick, document.hidden ? POLL_MS * 4 : POLL_MS);
		};
		tick();
	}

	async poll() {
		const res = await fetch(this.url, { cache: 'no-store' });
		if (!res.ok) throw new Error(String(res.status));
		const data = await res.json();
		if (!Array.isArray(data.ac)) throw new Error('bad feed');
		const now = Date.now();
		this.source = data.source || 'ADS-B';
		this.state = data.stale ? 'stale' : 'live';
		this.lastOk = now;
		this.failures = 0;
		const seen = new Set();
		for (const a of data.ac) {
			if (!a.hex || typeof a.lat !== 'number') continue;
			const age = (a.seen_pos ?? 0) * 1000;
			if (age > 45e3) continue;
			seen.add(a.hex);
			const [x, y] = this.project(a.lat, a.lon);
			const ground = a.alt_baro === 'ground';
			const altFt = ground ? FIELD_FT : typeof a.alt_baro === 'number' ? a.alt_baro + (this.qnh - 1013.25) * 27 : typeof a.alt_geom === 'number' ? a.alt_geom : null;
			if (altFt == null) continue;
			const alt = Math.max(0, (altFt - FIELD_FT) * FT);
			const gs = (a.gs ?? 0) * KT;
			const track = a.track ?? a.true_heading ?? null;
			const hdg = track == null ? null : this.angle(track);
			const vs = ((a.baro_rate ?? a.geom_rate ?? 0) * FT) / 60;
			const callsign = (a.flight || '').trim() || a.r || a.hex.toUpperCase();
			const prefix = /^[A-Z]{3}\d/.test(callsign) ? callsign.slice(0, 3) : '';
			let p = this.aircraft.get(a.hex);
			const fixAt = now - age;
			if (!p) {
				p = { hex: a.hex, live: true, x, y, alt, hdg: hdg ?? 0, ox: 0, oy: 0, oalt: 0, trail: [], first: now };
				this.aircraft.set(a.hex, p);
			} else if (fixAt > p.fixAt + 200) {
				// Keep what is on screen where it is, and let the difference to the new report fade.
				const shown = this.#shown(p, now);
				p.ox = shown.x - (x + Math.cos(hdg ?? p.hdg) * gs * (age / 1000));
				p.oy = shown.y - (y + Math.sin(hdg ?? p.hdg) * gs * (age / 1000));
				p.oalt = shown.alt - alt;
				p.easeAt = now;
			}
			if (!p.fixAt || fixAt > p.fixAt + 200) {
				p.fx = x;
				p.fy = y;
				p.falt = alt;
				p.fixAt = fixAt;
				if (hdg != null) p.fhdg = hdg;
				p.trail.push([x, y, alt]);
				if (p.trail.length > 40) p.trail.shift();
			}
			p.gs = gs;
			p.vs = vs;
			p.ground = ground;
			p.callsign = callsign;
			p.airline = prefix;
			p.airlineName = AIRLINES[prefix]?.name || '';
			p.rawType = a.t || '';
			p.type = typeSpec(a.t) ? a.t : guessType(a);
			p.desc = a.desc || TYPES[a.t]?.name || a.t || '';
			p.reg = a.r || '';
			p.squawk = a.squawk || '';
			p.seenAt = now - (a.seen ?? 0) * 1000;
			p.lat = a.lat;
			p.lon = a.lon;
			p.altFt = altFt;
			p.range = Math.hypot(x, y);
		}
		for (const [hex, p] of this.aircraft) {
			if (!seen.has(hex) && now - p.fixAt > 70e3) this.aircraft.delete(hex);
		}
		for (const [hex, at] of this.handed) if (now - at > 40 * 60e3) this.handed.delete(hex);
		this.onupdate?.();
	}

	#shown(p, now) {
		const dt = Math.min(25, Math.max(0, (now - p.fixAt) / 1000));
		const h = p.fhdg ?? p.hdg;
		const ease = p.easeAt ? Math.exp(-(now - p.easeAt) / 1400) : 0;
		return {
			x: p.fx + Math.cos(h) * p.gs * dt + p.ox * ease,
			y: p.fy + Math.sin(h) * p.gs * dt + p.oy * ease,
			alt: Math.max(0, p.falt + p.vs * dt + p.oalt * ease),
		};
	}

	/** Moves every aircraft to where it should be drawn now. */
	update(now) {
		for (const p of this.aircraft.values()) {
			if (!p.fixAt) continue;
			const s = this.#shown(p, now);
			p.x = s.x;
			p.y = s.y;
			p.alt = p.ground ? 0 : s.alt;
			if (p.fhdg != null) {
				let d = p.fhdg - p.hdg;
				while (d > Math.PI) d -= 2 * Math.PI;
				while (d < -Math.PI) d += 2 * Math.PI;
				p.hdg += d * 0.12;
			}
			p.v = p.gs;
			p.age = (now - p.fixAt) / 1000;
			p.lights = p.ground ? 'taxi' : 'air';
			p.spec = typeSpec(p.type) || TYPES.A320;
			p.half = Math.max(p.spec.len, p.spec.span) / 2;
		}
	}

	/** The aircraft to draw on the map: near, low, and not already handed to the model. */
	visible(clip) {
		const out = [];
		for (const p of this.aircraft.values()) {
			if (this.handed.has(p.hex) || p.x == null) continue;
			if (p.alt > 3200 || p.age > 60) continue;
			if (Math.hypot((p.x - clip[0]) / (clip[2] + 2600), (p.y - clip[1]) / (clip[3] + 2600)) > 1) continue;
			out.push(p);
		}
		return out;
	}
}

function guessType(a) {
	switch (a.category) {
		case 'A7':
			return 'HELI';
		case 'A1':
			return 'C208';
		case 'A2':
			return 'GLF5';
		case 'A5':
			return 'A333';
		default:
			return 'A320';
	}
}

/**
 * Which runway a live aircraft is lined up with, if any: { rw, dir, dist to touchdown in metres }.
 * `runways` are the model's, with a, b, ux, uy and len. The receivers around Jakarta tend to lose
 * arrivals at two or three thousand feet, so this looks out to twenty kilometres; of the parallel
 * runways it picks the one whose centreline the aircraft is nearest.
 */
export function onFinal(p, runways) {
	if (p.ground || p.alt > 1350 || p.vs > 1.5) return null;
	let best = null;
	for (const rw of runways) {
		for (const dir of [1, -1]) {
			const thr = dir > 0 ? rw.a : rw.b;
			const ux = rw.ux * dir;
			const uy = rw.uy * dir;
			const dx = p.x - thr[0];
			const dy = p.y - thr[1];
			const along = dx * ux + dy * uy; // negative before the threshold
			const across = Math.abs(-dx * uy + dy * ux);
			if (along > 300 || along < -21000 || across > 160 + Math.abs(along) * 0.03) continue;
			let d = Math.atan2(uy, ux) - p.hdg;
			while (d > Math.PI) d -= 2 * Math.PI;
			while (d < -Math.PI) d += 2 * Math.PI;
			if (Math.abs(d) > 0.2) continue;
			// On a three-degree path, give or take (and often level below it before the glide slope comes in).
			const want = Math.max(0, -along) * 0.0524;
			if (p.alt - want > 140 + want * 0.4 || want - p.alt > 180 + want * 0.55) continue;
			if (!best || across < best.across) best = { rw, dir, dist: 380 - along, across };
		}
	}
	return best;
}

/**
 * The direction a climbing aircraft has just departed in, if it looks like a departure from here:
 * +1 towards +x (the 07s), -1 towards -x (the 25s).
 */
export function departing(p, runways) {
	if (p.ground || p.vs < 3 || p.alt < 150 || p.alt > 1600 || Math.hypot(p.x, p.y) > 13000) return 0;
	const rw = runways[0];
	const axis = Math.atan2(rw.uy, rw.ux);
	for (const dir of [1, -1]) {
		let d = axis + (dir > 0 ? 0 : Math.PI) - p.hdg;
		while (d > Math.PI) d -= 2 * Math.PI;
		while (d < -Math.PI) d += 2 * Math.PI;
		// Past the middle of the field in the direction it is flying.
		if (Math.abs(d) < 0.4 && (p.x * rw.ux + p.y * rw.uy) * dir > 0) return dir;
	}
	return 0;
}
