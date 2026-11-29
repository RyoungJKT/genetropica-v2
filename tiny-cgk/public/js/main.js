// Tiny CGK: a small live model of Soekarno-Hatta. This file loads the map, starts the traffic model
// and the live feeds, and runs the frame loop.
import { BaseMap } from './basemap.js';
import { TaxiGraph } from './graph.js';
import { LiveFeed, departing, onFinal } from './live.js';
import { Scene } from './scene.js';
import { Sim } from './sim.js';
import { Sky, flowFor, readWeather } from './sky.js';
import { Traffic } from './traffic.js';
import { Trains } from './trains.js';
import { Panel } from './ui.js';
import { View } from './view.js';

const params = new URLSearchParams(location.search);
// ?t=2026-11-30T03:00:00Z shows the airport at another moment; the clock then runs on from there.
const clockOffset = params.has('t') ? Date.parse(params.get('t')) - Date.now() : 0;
// ?rate=10 runs the model's clock ten times as fast (the live feeds stay in real time).
const clockRate = Math.max(1, Math.min(60, Number(params.get('rate')) || 1));
const clockStart = Date.now();

const data = await (await fetch('data/map.json')).json();
const basemap = new BaseMap(data);
const canvas = document.getElementById('map');
const view = new View(canvas, basemap, data.meta.clip);
const graph = new TaxiGraph(data.graph);
const sim = new Sim(data, graph);
const live = new LiveFeed(data.meta);
const sky = new Sky(data.meta.clip, data.meta.rot);
const scene = new Scene(view, sim, live, data.meta.clip);
const trains = new Trains(data, view);
const traffic = new Traffic(data, view);
scene.setPlaces(data);

const app = {
	sim,
	live,
	sky,
	view,
	rot: data.meta.rot,
	weather: null,
	selected: null,
	follow: false,
	tv: false,
	now: () => clockStart + (Date.now() - clockStart) * clockRate + clockOffset,
	select(f, fly = false) {
		app.selected = f || null;
		app.setFollow(false);
		panel.showPlane(app.selected);
		if (f && fly) {
			view.flyTo({ x: f.x, y: f.y + f.alt * 0.62, scale: Math.max(view.scale, f.alt > 3 ? 0.45 : 1.1) }, 900);
			app.followAfter = performance.now() + 950;
		}
	},
	setFollow(on) {
		app.follow = on && !!app.selected;
		app.followAfter = 0;
		panel?.setFollow(app.follow);
	},
	setShowModel(on) {
		scene.showModel = on;
		if (!on && app.selected && app.selected.live !== true) app.select(null);
	},
	setTv(on) {
		app.tv = on;
		document.body.classList.toggle('tv', on);
		document.getElementById('toggle-tv').checked = on;
		tvNext = 0;
		if (!on) {
			panel.tvCaption(null);
			app.select(null);
		}
	},
	zoom(factor) {
		view.flyTo({ x: view.x, y: view.y, scale: Math.max(view.minScale, Math.min(view.maxScale, view.scale * factor)) }, 260);
	},
	goHome() {
		app.setFollow(false);
		view.flyTo(view.home(panel.width()), 800);
	},
};
const panel = new Panel(app);
window.app = app; // for poking at from the console

// ------------------------------------------------------------------ weather and the runway in use

function applyWeather(w) {
	app.weather = w;
	if (w) {
		sky.setWeather(w);
		live.qnh = w.altim || 1013;
	}
	// A real aircraft seen landing or departing settles the direction; otherwise the wind does.
	if (!observedFlow || app.now() - observedFlow.at > 40 * 60e3) sim.flow = flowFor(w ? readWeather(w) : null, app.now());
}

let observedFlow = null;
async function pollWeather() {
	try {
		const res = await fetch('api/weather');
		if (!res.ok) throw new Error(String(res.status));
		applyWeather(await res.json());
	} catch {
		if (!app.weather) applyWeather(null);
	}
}

// Test hooks: ?wx=rain|storm|haze|clear and ?sun=<elevation in degrees>.
if (params.has('wx') || params.has('sun')) {
	const preset = { rain: { rain: 0.7, cloud: 0.9 }, storm: { rain: 1, thunder: 1, cloud: 1 }, haze: { haze: 0.8 }, clear: { cloud: 0, rain: 0, haze: 0 }, cloudy: { cloud: 0.8 } }[params.get('wx')] || {};
	sky.override = { ...preset };
	if (params.has('sun')) sky.override.elevation = Number(params.get('sun'));
}

// ------------------------------------------------------------------ live aircraft and the hand-over

live.onupdate = () => {
	const now = app.now();
	for (const p of live.aircraft.values()) {
		if (p.x == null) live.update(Date.now());
		p.final = onFinal(p, sim.runways);
		const dir = p.final ? p.final.dir : departing(p, sim.runways);
		if (p.final) p.finalAt = Date.now();
		if (dir) {
			// What real aircraft are doing settles which way the runways are in use.
			observedFlow = { dir, at: now };
			sim.flow = dir;
		}
	}
};

function handOver() {
	const nowReal = Date.now();
	for (const p of live.aircraft.values()) {
		if (live.handed.has(p.hex) || !p.finalAt || nowReal - p.finalAt > 30e3 || p.x == null) continue;
		const fin = onFinal(p, sim.runways);
		if (!fin) continue;
		// The receivers lose most arrivals well before the ground: from there the model lands them.
		const lost = nowReal - p.fixAt > 13e3 && p.falt < 1350;
		if (p.alt < 75 || lost) {
			const tau = Math.max(4, fin.dist / 72);
			const f = sim.adopt({ hex: p.hex, callsign: p.callsign, type: p.type, reg: p.reg, airline: p.airline }, fin.rw, fin.dir, tau);
			live.handed.set(p.hex, nowReal);
			if (f && app.selected === p) app.select(f);
		}
	}
}

// ------------------------------------------------------------------ pointer

view.onclick = (x, y) => {
	if (app.tv) return app.setTv(false);
	const f = scene.pick(x, y);
	app.select(f || null);
};
view.onhover = (x, y) => canvas.classList.toggle('pointing', !!scene.pick(x, y));
view.ongrab = (kind) => {
	if (kind !== 'zoom') app.setFollow(false);
};
window.addEventListener('keydown', (e) => {
	// Typing in the search field is not for the map; a ticked box still lets Escape and the arrows through.
	if (e.target instanceof HTMLInputElement && e.target.type !== 'checkbox') return;
	if (e.key === 'Escape') {
		if (app.tv) app.setTv(false);
		else app.select(null);
	} else if (e.key === '+' || e.key === '=') app.zoom(1.5);
	else if (e.key === '-') app.zoom(1 / 1.5);
	else if (e.key === '/') {
		e.preventDefault();
		panel.toggleSearch(true);
	} else if (e.key.startsWith('Arrow')) {
		const step = 120 / view.scale;
		view.flyTo({ x: view.x + (e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0), y: view.y + (e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0), scale: view.scale }, 200);
	}
});

// ------------------------------------------------------------------ TV mode

let tvNext = 0;
function tvPick(nowPerf) {
	if (nowPerf < tvNext && app.selected && (sim.flights.has(app.selected.id) || live.aircraft.has(app.selected.hex))) return;
	const score = { roll: 9, approach: 8, rollout: 8, lineup: 7, goaround: 9, climb: 5, pushback: 5, taxiout: 4, taxiin: 4, holding: 3, startup: 2 };
	const options = [...sim.flights.values()].filter((f) => score[f.phase] && f !== app.selected && Math.hypot(f.x - data.meta.clip[0], f.y - data.meta.clip[1]) < 5200);
	for (const p of live.visible(data.meta.clip)) if (p !== app.selected) options.push(p);
	if (!options.length) return;
	options.sort((a, b) => (b.live === true ? 10 : score[b.phase]) + (b.seed || 0) - ((a.live === true ? 10 : score[a.phase]) + (a.seed || 0)));
	const f = options[Math.floor(Math.random() * Math.min(3, options.length))];
	app.selected = f;
	app.follow = true;
	app.followAfter = nowPerf + 1500;
	view.flyTo({ x: f.x, y: f.y + f.alt * 0.62, scale: f.alt > 3 || f.phase === 'roll' ? 0.5 : 0.95 }, 1500);
	tvNext = nowPerf + 22000;
}

// ------------------------------------------------------------------ the frame loop

Object.assign(view, view.home(panel.width()));
if (params.has('x')) Object.assign(view, { x: +params.get('x'), y: +params.get('y'), scale: +params.get('s') });
view.buildBackdrop();
applyWeather(null);
await Promise.race([pollWeather(), new Promise((r) => setTimeout(r, 1500))]);
sim.start(app.now());
live.start();
setInterval(pollWeather, 5 * 60e3);

let last = performance.now();
let lastUi = 0;
let lastHand = 0;
let ready = false;
let frames = 0;

function frame(nowPerf) {
	const dt = Math.min(0.25, (nowPerf - last) / 1000);
	last = nowPerf;
	const now = app.now();
	const t = nowPerf / 1000;

	// Keep the model at the present. After a long sleep (a hidden tab) start it again instead of catching up.
	let behind = (now - sim.time) / 1000;
	if (behind > 300 || behind < -2) sim.start(now);
	else {
		let n = 0;
		while (behind > 0.001 && n++ < 60) {
			const h = Math.min(behind > 3 ? 0.5 : 0.1, behind);
			sim.step(h);
			behind -= h;
		}
	}
	live.update(Date.now());
	if (nowPerf - lastHand > 1000) {
		lastHand = nowPerf;
		handOver();
	}
	trains.update(now);
	sky.update(now, dt);
	traffic.update(now, dt * clockRate, sky);

	// A selection that has left the map lets go.
	if (app.selected && !(sim.flights.has(app.selected.id) || live.aircraft.has(app.selected.hex))) {
		if (app.tv) app.selected = null;
		else app.select(null);
	}
	if (app.tv) tvPick(nowPerf);
	view.step(nowPerf, dt);
	if (app.follow && app.selected && nowPerf > (app.followAfter || 0) && !view.dragging) {
		const f = app.selected;
		const k = 1 - Math.exp(-dt * 5);
		view.x += (f.x - view.x) * k;
		view.y += (f.y + f.alt * 0.62 - view.y) * k;
	}

	const ctx = view.ctx;
	view.drawBase();
	view.screenSpace();
	scene.collect();
	traffic.draw(ctx);
	trains.draw(ctx, sky.night);
	scene.drawRoute(ctx, app.selected);
	scene.drawShadows(ctx);
	scene.drawAircraft(ctx, false, t);
	traffic.drawKites(ctx, t);
	sky.drawShadows(ctx, view);
	sky.drawTint(ctx, view);
	view.drawLights(sky.night);
	view.screenSpace();
	traffic.drawLamps(ctx, sky.night);
	trains.drawLamps(ctx, sky.night);
	scene.drawLamps(ctx, false, t, sky.night);
	sky.drawHaze(ctx, view);
	sky.drawRing(ctx, view, t);
	view.screenSpace();
	scene.drawAircraft(ctx, true, t, sky.night * 0.55);
	scene.drawLamps(ctx, true, t, sky.night);
	sky.drawRain(ctx, view, t);
	view.screenSpace();
	scene.drawPlaces(ctx, sky.night);
	scene.drawSelection(ctx, app.selected, t);
	scene.drawLabels(ctx, app.selected, t, sky.night);
	const pending = view.pump(ready ? 7 : 40);
	window.pending = pending;

	if (!ready && (pending === 0 || ++frames > 240)) {
		ready = true;
		panel.hideWelcome();
	}
	if (nowPerf - lastUi > 500) {
		lastUi = nowPerf;
		panel.refresh();
		if (app.tv) panel.tvCaption(app.selected);
	}
	panel.drawScope(t);
	requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
