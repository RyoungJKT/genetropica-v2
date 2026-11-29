// How long things take in the model, to catch queues that never clear:  node test/sim-stats.mjs [minutes] [ISO time]
import { readFileSync } from 'node:fs';
import { TaxiGraph } from '../public/js/graph.js';
import { Sim } from '../public/js/sim.js';
import { localTime } from '../public/js/timetable.js';

const map = JSON.parse(readFileSync(new URL('../public/data/map.json', import.meta.url)));
const minutes = Number(process.argv[2] || 180);
const now = process.argv[3] ? Date.parse(process.argv[3]) : Date.now();
const sim = new Sim(map, new TaxiGraph(map.graph));
sim.start(now);
const seen = new Map();
const done = { out: [], in: [], hold: [] };
let maxMoving = 0;
let overlaps = 0;
for (let i = 0; i < minutes * 600; i++) {
	sim.step(0.1);
	let moving = 0;
	const ground = [];
	for (const f of sim.flights.values()) {
		let r = seen.get(f.id);
		if (!r) seen.set(f.id, (r = { phase: f.phase, at: {} }));
		if (f.phase !== r.phase || !r.at[f.phase]) {
			r.at[f.phase] ??= sim.time;
			if (f.phase === 'roll' && r.at.pushback) done.out.push([(sim.time - r.at.pushback) / 60e3, f.callsign, sim.runwayName(f.rw, f.dir)]);
			if (f.phase === 'roll' && r.at.holding) done.hold.push([(sim.time - r.at.holding) / 60e3, f.callsign]);
			if (f.phase === 'parked' && r.at.rollout) done.in.push([(sim.time - r.at.rollout) / 60e3, f.callsign, sim.runwayName(f.rw, f.dir), f.stand.zone]);
			r.phase = f.phase;
		}
		if (!['parked', 'stored'].includes(f.phase)) moving++;
		if (['taxiin', 'taxiout', 'holding', 'startup', 'pushback'].includes(f.phase)) ground.push(f);
	}
	if (i % 10 === 0) {
		for (let a = 0; a < ground.length; a++) for (let b = a + 1; b < ground.length; b++) if (Math.hypot(ground[a].x - ground[b].x, ground[a].y - ground[b].y) < 22) overlaps++;
	}
	maxMoving = Math.max(maxMoving, moving);
}
const summary = (list) => {
	if (!list.length) return 'none';
	const v = list.map((x) => x[0]).sort((a, b) => a - b);
	const worst = list.slice().sort((a, b) => b[0] - a[0])[0];
	return `n=${v.length} median ${v[v.length >> 1].toFixed(1)} min, 90% ${v[Math.floor(v.length * 0.9)].toFixed(1)}, max ${worst[0].toFixed(1)} (${worst.slice(1).join(' ')})`;
};
console.log(localTime(now), '+', minutes, 'min:', JSON.stringify(sim.counts));
console.log('gate to take-off roll:', summary(done.out));
console.log('holding short:        ', summary(done.hold));
console.log('touchdown to gate:    ', summary(done.in));
console.log('most aircraft moving at once:', maxMoving, '| seconds with two taxiing aircraft overlapping:', overlaps);
for (const l of sim.log.slice(-8)) console.log(' ', localTime(l.t), l.text);
