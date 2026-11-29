// Runs the traffic model without a browser and prints what it did:  node test/sim-run.mjs [minutes] [ISO time]
import { readFileSync } from 'node:fs';
import { TaxiGraph } from '../public/js/graph.js';
import { Sim } from '../public/js/sim.js';
import { dayRotations, dayOf, localTime } from '../public/js/timetable.js';

const map = JSON.parse(readFileSync(new URL('../public/data/map.json', import.meta.url)));
const minutes = Number(process.argv[2] || 30);
const now = process.argv[3] ? Date.parse(process.argv[3]) : Date.now();
const graph = new TaxiGraph(map.graph);
const sim = new Sim(map, graph);
const rots = dayRotations(dayOf(now));
console.log('local time', localTime(now), '| rotations today', rots.length, '| stands', sim.stands.length);
let t = performance.now();
sim.start(now);
console.log('warm start', Math.round(performance.now() - t), 'ms');
const phases = () => {
	const c = {};
	for (const f of sim.flights.values()) c[f.phase] = (c[f.phase] || 0) + 1;
	return c;
};
console.log('after warm start', phases(), sim.counts);
t = performance.now();
let maxBlocked = 0;
for (let i = 0; i < minutes * 60 * 10; i++) {
	sim.step(0.1);
	for (const f of sim.flights.values()) {
		if (!Number.isFinite(f.x) || !Number.isFinite(f.y) || !Number.isFinite(f.hdg)) throw new Error(`NaN in ${f.callsign} ${f.phase}`);
		if (f.blocked > maxBlocked) maxBlocked = f.blocked;
	}
	if (i % (5 * 600) === 0) console.log(localTime(sim.time), phases(), JSON.stringify(sim.counts));
}
console.log(`${minutes} min in`, Math.round(performance.now() - t), 'ms; longest block', Math.round(maxBlocked), 's');
for (const l of sim.log.slice(-12)) console.log(' ', localTime(l.t), l.text);
const zones = {};
for (const f of sim.flights.values()) if (f.stand) zones[f.stand.zone] = (zones[f.stand.zone] || 0) + 1;
console.log('stands in use by zone', zones);
