// Checks that a real aircraft lost on short final is recognised and landed by the model:  node test/handover.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { TaxiGraph } from '../public/js/graph.js';
import { Sim } from '../public/js/sim.js';
import { onFinal, LiveFeed } from '../public/js/live.js';

const map = JSON.parse(readFileSync(new URL('../public/data/map.json', import.meta.url)));
const sim = new Sim(map, new TaxiGraph(map.graph));
sim.start(Date.parse('2026-11-30T03:00:00Z'));
const feed = new LiveFeed(map.meta);

// The projection puts the airport reference point at the origin and the 07/25 runways along x.
const [ox, oy] = feed.project(map.meta.lat0, map.meta.lon0);
assert.ok(Math.hypot(ox, oy) < 1);
assert.ok(Math.abs(feed.angle(248.3) - Math.PI) < 0.01 || Math.abs(feed.angle(248.3) + Math.PI) < 0.01, 'a track of 248 degrees points along -x');
assert.ok(Math.abs(feed.angle(68.3)) < 0.01, 'a track of 068 degrees points along +x');

// An aircraft 5 km out on the 25R glide path, heading west.
const rw = sim.north;
const p = { x: rw.b[0] + 5000, y: rw.b[1], alt: 5000 * 0.0524, vs: -3.5, hdg: Math.PI, ground: false };
const fin = onFinal(p, sim.runways);
assert.ok(fin, 'recognised as on final');
assert.equal(fin.rw.ref, '07L/25R');
assert.equal(fin.dir, -1);
assert.ok(Math.abs(fin.dist - 5380) < 1);
// The same aircraft well off the centreline, or far too high, is not on final.
assert.equal(onFinal({ ...p, y: p.y + 900 }, sim.runways), null);
assert.equal(onFinal({ ...p, alt: 700 }, sim.runways), null);
assert.equal(onFinal({ ...p, hdg: 0 }, sim.runways), null);

const f = sim.adopt({ hex: 'abc123', callsign: 'GIA999', type: 'B738', reg: 'PK-GXX', airline: 'GIA' }, fin.rw, fin.dir, fin.dist / 72);
assert.ok(f, 'the model took it over');
assert.equal(f.phase, 'approach');
assert.equal(f.live, 'handover');
assert.ok(Math.hypot(f.x - p.x, f.y - p.y) < 30, `picked up where it was (${Math.round(Math.hypot(f.x - p.x, f.y - p.y))} m off)`);
for (let i = 0; i < 9000 && f.phase !== 'parked'; i++) sim.step(0.1);
assert.equal(f.phase, 'parked', 'and brought it to a stand');
assert.equal(f.stand.zone, 'T3');
console.log('handover ok:', f.callsign, 'parked at', f.stand.zone, f.stand.gate || '(remote)');
