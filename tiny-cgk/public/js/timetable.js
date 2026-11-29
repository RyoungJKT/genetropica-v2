// The modelled day at Soekarno-Hatta. Each calendar day (in WIB) gets the same timetable for every
// visitor: it is drawn from a random stream seeded by the date, so the 14:05 from Denpasar lands at
// 14:05 whoever is watching. The flights are invented; the airlines, fleets, routes, terminals and the
// rhythm of the day are those of the real airport.
import { AIRLINES, AIRPORTS, FREIGHTERS, OPERATORS, TYPES, parseWeights } from './data.js';

export const WIB = 7 * 3600 * 1000;
const DAY = 24 * 3600 * 1000;

/** Arrivals per hour of the local day. About three quarters of the real airport's traffic. */
const ARRIVALS = [4, 3, 2, 3, 6, 12, 19, 22, 23, 23, 22, 22, 22, 23, 23, 24, 24, 24, 23, 22, 19, 15, 11, 6];
/** Minimum seconds between two landings on the same side of the airport. */
const SPACING = 150;

export function mulberry(seed) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function hashText(text) {
	let h = 2166136261;
	for (let i = 0; i < text.length; i++) {
		h ^= text.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return h >>> 0;
}

function pick(rng, weighted) {
	let total = 0;
	for (const [, w] of weighted) total += w;
	let r = rng() * total;
	for (const [v, w] of weighted) {
		r -= w;
		if (r <= 0) return v;
	}
	return weighted[weighted.length - 1][0];
}

const parsed = (rows) => rows.map(([airline, share, fleet, routes]) => ({ airline, share, fleet: parseWeights(fleet), routes: parseWeights(routes) }));
const PAX = parsed(OPERATORS);
const CARGO = parsed(FREIGHTERS);

function registration(rng, pattern) {
	const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
	return pattern.replace(/[?#]/g, (c) => (c === '?' ? letters[Math.floor(rng() * 26)] : String(Math.floor(rng() * 10))));
}

/** A flight number that stays put for an airline on a route: odd into CGK, even out. */
function flightNumber(airline, place, inbound, nth) {
	const base = 100 + (hashText(airline + place) % 420) * 2;
	return base + (inbound ? 1 : 0) + nth * 10;
}

const days = new Map();

/** The day's rotations: an aircraft arrives, stands at a gate, and leaves again. */
export function dayRotations(day) {
	let list = days.get(day);
	if (!list) {
		list = buildDay(day);
		days.set(day, list);
		if (days.size > 6) days.delete(days.keys().next().value);
	}
	return list;
}

function buildDay(day) {
	const rng = mulberry(day * 7919 + 20231);
	const start = day * DAY - WIB; // local midnight, in UTC milliseconds
	const rotations = [];
	const seen = new Map();
	for (let hour = 0; hour < 24; hour++) {
		const mean = ARRIVALS[hour];
		const count = Math.max(0, Math.round(mean + (rng() - 0.5) * Math.sqrt(mean) * 1.6));
		for (let i = 0; i < count; i++) {
			const night = hour >= 21 || hour < 5;
			const cargo = rng() < (night ? 0.22 : 0.015);
			const op = cargo ? CARGO[Math.floor(pickIndex(rng, CARGO))] : PAX[Math.floor(pickIndex(rng, PAX))];
			let type = pick(rng, op.fleet);
			let from = pick(rng, op.routes);
			// Long sectors need the long-range aircraft of the fleet, if there is one.
			if (AIRPORTS[from][2] > 330 && TYPES[type].cls !== 'wide') {
				const wide = op.fleet.filter(([t]) => TYPES[t].cls === 'wide');
				if (wide.length) type = pick(rng, wide);
				else from = pick(rng, op.routes.filter(([r]) => AIRPORTS[r][2] <= 330).length ? op.routes.filter(([r]) => AIRPORTS[r][2] <= 330) : op.routes);
			}
			// Turboprops keep to the short hops.
			if (TYPES[type].cls === 'prop' && AIRPORTS[from][2] > 100) from = pick(rng, [['TKG', 2], ['CXP', 1], ['PLM', 1], ['TJQ', 1]]);
			const a = AIRLINES[op.airline];
			const sta = start + hour * 3600e3 + Math.floor(rng() * 3600) * 1000;
			const international = AIRPORTS[from][1] !== 'ID';
			const wide = TYPES[type].cls === 'wide';
			// How long on the ground: a quick turn for the domestic shuttles, hours for a long-haul widebody.
			let ground = cargo ? 80 + rng() * 100 : wide ? (international ? 95 + rng() * 110 : 60 + rng() * 45) : international ? 60 + rng() * 50 : 45 + rng() * 50;
			// Some aircraft sit out a few hours between flights, which keeps the aprons furnished.
			if (!cargo && !wide && rng() < 0.42) ground += 60 + rng() * 180;
			let to = rng() < 0.62 ? from : pick(rng, op.routes);
			if (AIRPORTS[to][2] > 330 && !wide) to = from;
			if (TYPES[type].cls === 'prop' && AIRPORTS[to][2] > 100) to = from;
			let std = sta + ground * 60e3;
			// The last arrivals of the evening stay the night and leave with the morning wave.
			const localHour = hour + 0;
			if (!cargo && !international && (localHour >= 20 || localHour < 1) && rng() < (localHour >= 22 || localHour < 1 ? 0.85 : 0.5)) {
				const nextMorning = start + (localHour < 1 ? 0 : DAY) + (4.9 + rng() * 2.9) * 3600e3;
				std = Math.round(nextMorning / 60e3) * 60e3;
				ground = (std - sta) / 60e3;
			}
			const keyIn = `${op.airline}${from}i`;
			const keyOut = `${op.airline}${to}o`;
			const nIn = seen.get(keyIn) || 0;
			const nOut = seen.get(keyOut) || 0;
			seen.set(keyIn, nIn + 1);
			seen.set(keyOut, nOut + 1);
			const numIn = flightNumber(op.airline, from, true, nIn);
			const numOut = flightNumber(op.airline, to, false, nOut);
			rotations.push({
				id: `${day}-${rotations.length}`,
				airline: op.airline,
				type,
				reg: registration(rng, a.reg),
				zone: cargo ? 'CARGO' : a.zone,
				side: cargo || a.zone === 'T1' ? 'S' : 'N',
				cargo,
				sta,
				std: Math.round(std / 60e3) * 60e3,
				from,
				to,
				arr: { fn: `${a.iata}${numIn}`, cs: `${op.airline}${numIn}` },
				dep: { fn: `${a.iata}${numOut}`, cs: `${op.airline}${numOut}` },
				r1: rng(),
				r2: rng(),
				r3: rng(),
			});
		}
	}
	// Space the landings out on each side of the airport.
	rotations.sort((p, q) => p.sta - q.sta);
	const last = { N: -Infinity, S: -Infinity };
	for (const r of rotations) {
		if (r.sta < last[r.side] + SPACING * 1000) {
			const shift = last[r.side] + SPACING * 1000 - r.sta;
			r.sta += shift;
			r.std += Math.ceil(shift / 60e3) * 60e3;
		}
		last[r.side] = r.sta;
	}
	return rotations;
}

function pickIndex(rng, ops) {
	let total = 0;
	for (const o of ops) total += o.share;
	let r = rng() * total;
	for (let i = 0; i < ops.length; i++) {
		r -= ops[i].share;
		if (r <= 0) return i;
	}
	return ops.length - 1;
}

export function dayOf(ms) {
	return Math.floor((ms + WIB) / DAY);
}

/** Every rotation that touches the span of time, from the days it spans (and the night before). */
export function rotationsBetween(fromMs, toMs) {
	const out = [];
	for (let d = dayOf(fromMs) - 1; d <= dayOf(toMs); d++) {
		for (const r of dayRotations(d)) if (r.std >= fromMs && r.sta <= toMs) out.push(r);
	}
	// The first and last landings of neighbouring days can crowd each other across midnight.
	out.sort((p, q) => p.sta - q.sta);
	return out;
}

export function localTime(ms) {
	const d = new Date(ms + WIB);
	return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

export function localHour(ms) {
	const d = new Date(ms + WIB);
	return d.getUTCHours() + d.getUTCMinutes() / 60;
}
