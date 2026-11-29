// The panel: what the airport is doing now, the arrivals and departures boards, the radar scope of
// real traffic, and the page of one aircraft.
import { drawAircraft } from './aircraft.js';
import { AIRLINES, AIRPORTS, TYPES, typeSpec } from './data.js';
import { standName } from './sim.js';
import { localTime } from './timetable.js';

const $ = (id) => document.getElementById(id);
const NM = 1852;

export class Panel {
	constructor(app) {
		this.app = app;
		this.tab = 'arr';
		this.shownId = null;
		const el = {};
		for (const id of ['panel', 'title', 'clock', 'back', 'follow', 'search-open', 'collapse', 'search-row', 'search', 'search-miss', 'home', 'plane', 'now-wx', 'now-land', 'now-dep', 'now-count', 'board-arr', 'board-dep', 'radar-list', 'radar-note', 'radar-badge', 'scope', 'plane-canvas', 'plane-badge', 'plane-airline', 'route-from', 'route-from-name', 'route-to', 'route-to-name', 'plane-status', 'plane-details', 'plane-source', 'toggle-model', 'toggle-tv', 'zoom-in', 'zoom-out', 'go-home', 'compass', 'feed-state', 'tv-caption', 'welcome', 'welcome-note']) el[id] = $(id);
		this.el = el;

		for (const b of document.querySelectorAll('.tabs button')) {
			b.addEventListener('click', () => this.showTab(b.dataset.tab));
		}
		el.back.addEventListener('click', () => app.select(null));
		el.follow.addEventListener('click', () => app.setFollow(!app.follow));
		el.collapse.addEventListener('click', () => this.setCollapsed(el.panel.dataset.collapsed !== 'true'));
		el['search-open'].addEventListener('click', () => this.toggleSearch());
		el.search.addEventListener('input', () => this.search(false));
		el.search.addEventListener('keydown', (e) => {
			if (e.key === 'Enter') this.search(true);
			if (e.key === 'Escape') this.toggleSearch(false);
		});
		el['toggle-model'].addEventListener('change', (e) => app.setShowModel(e.target.checked));
		el['toggle-tv'].addEventListener('change', (e) => app.setTv(e.target.checked));
		el['zoom-in'].addEventListener('click', () => app.zoom(1.6));
		el['zoom-out'].addEventListener('click', () => app.zoom(1 / 1.6));
		el['go-home'].addEventListener('click', () => app.goHome());
		// The map is turned so the runways lie level: the needle shows where north went.
		el.compass.firstElementChild.style.transform = `rotate(${app.rot}deg)`;
		el.compass.title = `North (the map is turned ${Math.round(app.rot)}° so the runways lie level)`;
		if (window.innerWidth <= 640) this.setCollapsed(true);
	}

	width() {
		const r = this.el.panel.getBoundingClientRect();
		return window.innerWidth > 640 && this.el.panel.dataset.collapsed !== 'true' ? r.right : 0;
	}

	setCollapsed(on) {
		this.el.panel.dataset.collapsed = String(on);
		this.el.collapse.setAttribute('aria-expanded', String(!on));
		this.el.collapse.setAttribute('aria-label', on ? 'Show the panel' : 'Hide the panel');
	}

	showTab(tab) {
		this.tab = tab;
		for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
		for (const t of ['arr', 'dep', 'radar', 'about']) $(`tab-${t}`).hidden = t !== tab;
		this.refresh(true);
	}

	toggleSearch(on = this.el['search-row'].hidden) {
		this.el['search-row'].hidden = !on;
		this.el['search-open'].setAttribute('aria-expanded', String(on));
		this.el['search-miss'].hidden = true;
		if (on) {
			this.setCollapsed(false);
			this.el.search.value = '';
			this.el.search.focus();
		}
	}

	search(commit) {
		const q = this.el.search.value.trim().toUpperCase().replace(/\s+/g, '');
		const miss = this.el['search-miss'];
		miss.hidden = true;
		if (q.length < 2) return;
		const all = [...this.app.live.aircraft.values(), ...this.app.sim.flights.values()];
		const keys = (f) => [f.callsign, f.fn, f.reg, f.reg?.replace('-', '')].filter(Boolean).map((k) => k.toUpperCase());
		const exact = all.find((f) => keys(f).includes(q));
		const partial = exact || all.find((f) => keys(f).some((k) => k.startsWith(q)));
		if (partial && (commit || exact)) {
			this.app.select(partial, true);
			this.toggleSearch(false);
		} else if (commit) {
			miss.textContent = `No aircraft matching “${this.el.search.value.trim()}” is on the map right now.`;
			miss.hidden = false;
		}
	}

	hideWelcome() {
		this.el.welcome.classList.add('gone');
	}

	// ---------------------------------------------------------------- refresh (about once a second)

	refresh(force) {
		const { app, el } = this;
		const now = app.now();
		el.clock.textContent = `${localTime(now)} WIB`;
		const live = app.live;
		const liveCount = [...live.aircraft.values()].length;
		el['feed-state'].className = live.state === 'live' ? 'live' : 'off';
		el['feed-state'].textContent = live.state === 'live' ? `ADS-B live · ${liveCount} tracked` : live.state === 'connecting' ? 'connecting…' : live.state === 'stale' ? 'ADS-B feed interrupted' : 'modelled traffic only';
		el['radar-badge'].textContent = liveCount ? String(liveCount) : '';

		if (app.selected) this.#plane(app.selected, now);
		if (el.panel.dataset.collapsed === 'true' && !force) return;
		if (app.selected) return;

		// What is going on now.
		const w = app.weather;
		const sky = app.sky.shown;
		const word = sky.thunder > 0.5 ? 'Thunderstorm' : sky.rain > 0.6 ? 'Rain' : sky.rain > 0.1 ? 'Light rain' : sky.haze > 0.4 ? 'Haze' : sky.cloud > 0.7 ? 'Overcast' : sky.cloud > 0.35 ? 'Partly cloudy' : app.sky.night > 0.5 ? 'Clear night' : 'Fair';
		const wind = w ? (typeof w.wdir === 'number' ? `${String(w.wdir).padStart(3, '0')}°/${w.wspd} kt` : `calm`) : '';
		el['now-wx'].textContent = w ? `${word} · ${w.temp}° · ${wind}` : `${word} (typical)`;
		el['now-wx'].title = w?.raw || 'No weather report: showing a typical day';
		const rw = app.sim.activeRunways();
		el['now-land'].textContent = rw.landing.join(' · ');
		el['now-dep'].textContent = rw.departing.join(' · ');
		let moving = 0;
		let parked = 0;
		for (const f of app.sim.flights.values()) {
			if (f.phase === 'parked' || f.phase === 'stored') parked++;
			else moving++;
		}
		el['now-count'].textContent = `${moving} moving · ${parked} parked`;

		if (this.tab === 'arr') this.#board(el['board-arr'], true, now);
		else if (this.tab === 'dep') this.#board(el['board-dep'], false, now);
		else if (this.tab === 'radar') this.#radarList();
	}

	#board(list, arrivals, now) {
		const sim = this.app.sim;
		const rows = [];
		for (const rot of sim.rots) {
			if (rot.adopted) continue;
			const t = arrivals ? rot.sta : rot.std;
			if (t < now - 9 * 60e3 || t > now + 80 * 60e3) continue;
			const f = sim.flights.get(rot.id);
			let status = '';
			let cls = '';
			if (arrivals) {
				if (!f) {
					if (sim.spawned.has(rot.id)) continue;
					status = 'Expected';
				} else if (f.phase === 'approach') [status, cls] = [f.tau < 60 ? 'Final' : 'Approach', 'go'];
				else if (f.phase === 'goaround') [status, cls] = ['Go-around', 'warn'];
				else if (f.phase === 'rollout') [status, cls] = ['Landed', 'go'];
				else if (f.phase === 'taxiin') [status, cls] = ['Taxiing', 'go'];
				else if (f.leg === 'arr') [status, cls] = ['At gate', 'done'];
				else continue;
			} else {
				if (!f) {
					if (!sim.spawned.has(rot.id)) status = 'Inbound';
					else if (rot.std < now) [status, cls] = ['Departed', 'done'];
					else continue;
				} else if (f.phase === 'parked') [status, cls] = rot.std - now < 0 ? ['Closing', 'warn'] : rot.std - now < 25 * 60e3 ? ['Boarding', 'go'] : ['On time', ''];
				else if (f.phase === 'pushback' || f.phase === 'startup') [status, cls] = ['Pushback', 'go'];
				else if (f.phase === 'taxiout') [status, cls] = ['Taxiing', 'go'];
				else if (f.phase === 'holding' || f.phase === 'lineup') [status, cls] = ['Runway', 'go'];
				else if (f.phase === 'roll' || f.phase === 'climb') [status, cls] = ['Airborne', 'done'];
				else if (f.phase === 'approach' || f.phase === 'rollout' || f.phase === 'taxiin' || f.phase === 'goaround') status = 'Inbound';
				else continue;
			}
			const place = arrivals ? rot.from : rot.to;
			rows.push({ t, fn: arrivals ? rot.arr.fn : rot.dep.fn, city: AIRPORTS[place]?.[0] || place, status, cls, id: f ? rot.id : '' });
		}
		rows.sort((a, b) => a.t - b.t);
		const key = rows.map((r) => r.fn + r.status + r.id).join('|');
		if (list.dataset.key === key) return;
		list.dataset.key = key;
		list.replaceChildren(
			...rows.slice(0, 14).map((r) => {
				const li = document.createElement('li');
				const b = document.createElement('button');
				b.type = 'button';
				b.disabled = !r.id;
				b.innerHTML = `<time></time><b></b><span class="city"></span><span class="st ${r.cls}"></span>`;
				b.children[0].textContent = localTime(r.t);
				b.children[1].textContent = r.fn;
				b.children[2].textContent = r.city;
				b.children[3].textContent = r.status;
				if (r.id) b.addEventListener('click', () => this.app.select(this.app.sim.flights.get(r.id), true));
				li.append(b);
				return li;
			}),
		);
		if (!rows.length) {
			const li = document.createElement('li');
			li.className = 'empty';
			li.textContent = arrivals ? 'No arrivals in the next hour.' : 'No departures in the next hour.';
			list.append(li);
		}
	}

	#radarList() {
		const { app, el } = this;
		const list = [...app.live.aircraft.values()].filter((p) => p.x != null).sort((a, b) => a.range - b.range);
		const state = app.live.state;
		el['radar-note'].textContent =
			state === 'live'
				? list.length
					? `Real aircraft within 40 nautical miles, heard by ${app.live.source} receivers. Those low and close to the airport appear on the map.`
					: `Connected to ${app.live.source}, but no aircraft are being heard near Jakarta just now.`
				: state === 'connecting'
					? 'Connecting to the ADS-B feed…'
					: 'The live ADS-B feed is not reachable from this copy of the page, so only modelled traffic is shown.';
		const key = list.map((p) => `${p.hex}${Math.round(p.altFt / 500)}${Math.round(p.range / 2000)}`).join('|');
		if (el['radar-list'].dataset.key === key) return;
		el['radar-list'].dataset.key = key;
		el['radar-list'].replaceChildren(
			...list.slice(0, 12).map((p) => {
				const li = document.createElement('li');
				const b = document.createElement('button');
				b.type = 'button';
				b.innerHTML = `<time></time><b></b><span class="city"></span><span class="st"></span>`;
				b.children[0].textContent = `${Math.round(p.range / NM)} nm`;
				b.children[1].textContent = p.callsign;
				b.children[2].textContent = p.rawType || p.desc || '';
				b.children[3].textContent = p.ground ? 'Ground' : `${fmtAlt(p.altFt)} ${p.vs > 2.5 ? '↑' : p.vs < -2.5 ? '↓' : ''}`;
				b.children[3].className = `st ${p.vs > 2.5 || p.vs < -2.5 ? 'go' : ''}`;
				b.addEventListener('click', () => app.select(p, true));
				li.append(b);
				return li;
			}),
		);
	}

	/** The radar scope: every aircraft the receivers hear within 40 NM, north up. */
	drawScope(time) {
		const { app, el } = this;
		if (this.tab !== 'radar' || app.selected || el.panel.dataset.collapsed === 'true') return;
		const c = el.scope;
		const ctx = c.getContext('2d');
		const W = c.width;
		const H = c.height;
		const cx = W / 2;
		const cy = H / 2;
		// The range closes in to the furthest aircraft heard, so a quiet sky is not a dot in the middle.
		let far = 0;
		for (const p of app.live.aircraft.values()) if (p.x != null) far = Math.max(far, p.range / NM);
		const want = far > 22 ? 40 : far > 11 ? 20 : 10;
		this.scopeRange = this.scopeRange ? this.scopeRange + (want - this.scopeRange) * 0.06 : want;
		const range = this.scopeRange;
		const pxPerNm = (H / 2 - 14) / range;
		const rot = (app.rot * Math.PI) / 180;
		ctx.clearRect(0, 0, W, H);
		ctx.lineWidth = 1.5;
		ctx.font = '500 17px ui-sans-serif, system-ui, sans-serif';
		for (const nm of [5, 10, 20, 40]) {
			if (nm > range * 1.05 || nm < range / 4.5) continue;
			ctx.beginPath();
			ctx.arc(cx, cy, nm * pxPerNm, 0, Math.PI * 2);
			ctx.strokeStyle = 'rgb(94 234 212 / 0.2)';
			ctx.stroke();
			ctx.fillStyle = 'rgb(94 234 212 / 0.45)';
			ctx.fillText(`${nm}`, cx + 5, cy - nm * pxPerNm + 18);
		}
		// The sweep.
		const sweep = (time * 0.9) % (Math.PI * 2);
		const g = ctx.createConicGradient(sweep - Math.PI / 2, cx, cy);
		g.addColorStop(0, 'rgb(94 234 212 / 0)');
		g.addColorStop(0.88, 'rgb(94 234 212 / 0)');
		g.addColorStop(1, 'rgb(94 234 212 / 0.16)');
		ctx.fillStyle = g;
		ctx.beginPath();
		ctx.arc(cx, cy, range * pxPerNm, 0, Math.PI * 2);
		ctx.fill();
		const taken = [];
		// Map frame (runways along x) back to north-up for the scope.
		const toScope = (x, y) => {
			const e = x * Math.cos(rot) - y * Math.sin(rot);
			const n = x * Math.sin(rot) + y * Math.cos(rot);
			return [cx + (e / NM) * pxPerNm, cy - (n / NM) * pxPerNm];
		};
		ctx.strokeStyle = 'rgb(255 255 255 / 0.85)';
		ctx.lineWidth = 2.5;
		for (const r of app.sim.runways) {
			const a = toScope(r.a[0], r.a[1]);
			const b = toScope(r.b[0], r.b[1]);
			ctx.beginPath();
			ctx.moveTo(a[0], a[1]);
			ctx.lineTo(b[0], b[1]);
			ctx.stroke();
		}
		for (const p of app.live.aircraft.values()) {
			if (p.x == null) continue;
			const [x, y] = toScope(p.x, p.y);
			if (Math.hypot(x - cx, y - cy) > range * pxPerNm + 6) continue;
			ctx.beginPath();
			for (let i = 0; i < p.trail.length; i++) {
				const [tx, ty] = toScope(p.trail[i][0], p.trail[i][1]);
				if (i === 0) ctx.moveTo(tx, ty);
				else ctx.lineTo(tx, ty);
			}
			ctx.lineTo(x, y);
			ctx.strokeStyle = 'rgb(74 222 128 / 0.4)';
			ctx.lineWidth = 2;
			ctx.stroke();
			const h = p.hdg + rot; // back to an east-anticlockwise angle in the north-up frame
			ctx.save();
			ctx.translate(x, y);
			ctx.rotate(-h);
			ctx.beginPath();
			ctx.moveTo(9, 0);
			ctx.lineTo(-6, 5.5);
			ctx.lineTo(-3, 0);
			ctx.lineTo(-6, -5.5);
			ctx.closePath();
			ctx.fillStyle = p === app.selected ? '#fff' : '#4ade80';
			ctx.fill();
			ctx.restore();
			// A callsign beside the blip, on whichever side is free; none if it would sit on another.
			const tw = ctx.measureText(p.callsign).width;
			for (const [lx, ly] of [[x + 11, y - 7], [x - tw - 11, y - 7], [x + 11, y + 20], [x - tw - 11, y + 20]]) {
				if (lx < 2 || lx + tw > W - 2 || taken.some((r) => lx < r[0] + r[2] + 4 && lx + tw + 4 > r[0] && Math.abs(ly - r[1]) < 19)) continue;
				taken.push([lx, ly, tw]);
				ctx.fillStyle = 'rgb(226 255 240 / 0.92)';
				ctx.fillText(p.callsign, lx, ly);
				break;
			}
		}
		if (app.live.state !== 'live') {
			ctx.fillStyle = 'rgb(226 240 255 / 0.7)';
			ctx.textAlign = 'center';
			ctx.fillText(app.live.state === 'connecting' ? 'Connecting…' : 'Live feed not available', cx, H - 22);
			ctx.textAlign = 'left';
		}
	}

	// ---------------------------------------------------------------- one aircraft

	showPlane(f) {
		const { el } = this;
		const on = !!f;
		el.panel.dataset.view = on ? 'plane' : 'home';
		el.home.hidden = on;
		el.plane.hidden = !on;
		el.back.hidden = !on;
		el.follow.hidden = !on;
		el['search-open'].hidden = on;
		el.clock.hidden = on;
		if (!on) {
			el.title.textContent = 'Tiny CGK';
			this.shownId = null;
			this.refresh(true);
			return;
		}
		this.setCollapsed(false);
		this.shownId = null;
		this.#plane(f, this.app.now());
	}

	setFollow(on) {
		this.el.follow.setAttribute('aria-pressed', String(on));
		this.el.follow.setAttribute('aria-label', on ? 'Stop following' : 'Follow this aircraft');
	}

	#plane(f, now) {
		const { el, app } = this;
		const spec = typeSpec(f.type) || TYPES.A320;
		const real = f.live === true;
		const airline = AIRLINES[f.airline];
		el.title.textContent = f.fn || f.callsign || f.reg;
		const idKey = `${f.id || f.hex}|${f.callsign}|${f.type}`;
		if (this.shownId !== idKey) {
			this.shownId = idKey;
			// The aircraft in its livery, as the map draws it.
			const c = el['plane-canvas'];
			const ctx = c.getContext('2d');
			ctx.clearRect(0, 0, c.width, c.height);
			const scale = Math.min((c.width / 2 - 40) / spec.len, (c.height / 2 - 28) / (spec.span * 0.62 + 6));
			const fake = { scale, dpr: 2, toScreen: () => [c.width / 4 + 4, c.height / 4 + 8] };
			ctx.save();
			ctx.scale(2, 2);
			ctx.rotate(0);
			const pose = { ...f, x: 0, y: 0, alt: 0, hdg: 0.42 };
			// A soft shadow under it.
			ctx.beginPath();
			ctx.ellipse(c.width / 4 + 10, c.height / 4 + 16, spec.len * scale * 0.46, spec.span * scale * 0.2, -0.42, 0, Math.PI * 2);
			ctx.fillStyle = 'rgb(40 60 70 / 0.12)';
			ctx.fill();
			drawAircraft(ctx, fake, pose, { swell: 1 });
			ctx.restore();
			el['plane-badge'].textContent = real ? 'Live' : f.live === 'handover' ? 'Tracked in · modelled' : 'Modelled';
			el['plane-badge'].className = real ? 'live' : '';
		}
		const name = airline?.name || f.airlineName || (real ? 'Private or unknown operator' : '');
		el['plane-airline'].textContent = [name, f.callsign && f.callsign !== el.title.textContent ? `callsign ${f.callsign}` : ''].filter(Boolean).join(' · ');

		const rot = f.rot;
		const place = (code) => (code ? [code, AIRPORTS[code]?.[0] || ''] : ['', '']);
		let from = ['', ''];
		let to = ['', ''];
		if (rot && !rot.adopted && f.phase !== 'stored') {
			if (f.leg === 'arr') [from, to] = [place(rot.from), ['CGK', 'Jakarta']];
			else [from, to] = [['CGK', 'Jakarta'], place(rot.to)];
		}
		const hasRoute = !!from[0];
		el['route-from'].parentElement.parentElement.hidden = !hasRoute;
		if (hasRoute) {
			el['route-from'].textContent = from[0];
			el['route-from-name'].textContent = from[1];
			el['route-to'].textContent = to[0];
			el['route-to-name'].textContent = to[1];
		}

		const rows = [];
		if (real) {
			const fin = f.final;
			el['plane-status'].textContent = f.ground ? 'On the ground' : fin ? `On final for runway ${app.sim.runwayName(fin.rw, fin.dir)}` : f.vs > 2.5 ? 'Climbing' : f.vs < -2.5 ? 'Descending' : 'In level flight';
			rows.push(['Aircraft', f.desc || spec.name], ['Registration', f.reg || '–']);
			rows.push(['Altitude', f.ground ? 'ground' : fmtAlt(f.altFt)], ['Ground speed', `${Math.round(f.gs / 0.514444)} kt`]);
			rows.push(['From the airport', `${(f.range / NM).toFixed(1)} NM`]);
			if (f.squawk) rows.push(['Squawk', f.squawk]);
			rows.push(['Last heard', `${Math.max(0, Math.round((Date.now() - f.seenAt) / 1000))} s ago`]);
			el['plane-source'].textContent = `A real aircraft: position from ${app.live.source} ADS-B receivers.`;
		} else {
			el['plane-status'].textContent = app.sim.describe(f);
			rows.push(['Aircraft', spec.name], ['Registration', f.reg || '–']);
			if (f.alt > 3) rows.push(['Altitude', fmtAlt(f.alt / 0.3048 + 34)]);
			if (f.v > 0.5) rows.push([f.alt > 3 ? 'Ground speed' : 'Taxi speed', `${Math.round(f.v / 0.514444)} kt`]);
			if (f.stand && f.phase !== 'climb' && f.phase !== 'roll') rows.push(['Stand', cap(standName(f.stand))]);
			if (rot && !rot.adopted && f.phase !== 'stored') {
				if (f.leg === 'arr') rows.push(['Scheduled in', `${localTime(rot.sta)} WIB`], ['Next', `${rot.dep.fn} to ${AIRPORTS[rot.to]?.[0] || rot.to}, ${localTime(rot.std)}`]);
				else rows.push(['Scheduled out', `${localTime(rot.std)} WIB`], ['Arrived as', `${rot.arr.fn} from ${AIRPORTS[rot.from]?.[0] || rot.from}`]);
			}
			el['plane-source'].textContent =
				f.live === 'handover'
					? 'A real aircraft, tracked by ADS-B down the approach. The receivers lose it near the ground, so its landing and taxi are modelled.'
					: f.phase === 'stored'
						? 'Scenery: a modelled aircraft on the maintenance apron.'
						: 'A modelled flight: the airline, aircraft type, route and terminal are real, the flight itself is invented.';
		}
		const key = rows.map((r) => r.join(':')).join('|');
		if (el['plane-details'].dataset.key !== key) {
			el['plane-details'].dataset.key = key;
			el['plane-details'].replaceChildren(
				...rows.flatMap(([k, v]) => {
					const dt = document.createElement('dt');
					dt.textContent = k;
					const dd = document.createElement('dd');
					dd.textContent = v;
					return [dt, dd];
				}),
			);
		}
	}

	tvCaption(f) {
		const el = this.el['tv-caption'];
		if (!f) {
			el.hidden = true;
			return;
		}
		el.hidden = false;
		const status = f.live === true ? (f.vs > 2.5 ? 'Climbing' : f.vs < -2.5 ? 'Descending' : 'Tracked live') : this.app.sim.describe(f);
		const name = AIRLINES[f.airline]?.name || '';
		el.innerHTML = '<b></b><small></small>';
		el.firstChild.textContent = `${f.fn || f.callsign}${name ? ` · ${name}` : ''}`;
		el.lastChild.textContent = status;
	}
}

function fmtAlt(ft) {
	return `${(Math.round(ft / 25) * 25).toLocaleString('en-US')} ft`;
}

function cap(s) {
	return s.charAt(0).toUpperCase() + s.slice(1);
}
