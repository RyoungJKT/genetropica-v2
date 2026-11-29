// Everything that moves, drawn each frame over the base map: aircraft and their shadows, their
// lamps after dark, and the callsign labels.
import { drawAircraft, drawLamps, drawShadow, hit, swell } from './aircraft.js';
import { liveryFor } from './data.js';

const STILL = new Set(['parked', 'stored']);

export class Scene {
	constructor(view, sim, live, clip) {
		this.view = view;
		this.sim = sim;
		this.live = live;
		this.clip = clip;
		this.list = [];
		this.labels = [];
		this.showModel = true;
	}

	/** Names of places on the map, from its own data: terminals, runway ends, stations and aprons. */
	setPlaces(map) {
		const places = [];
		for (const l of map.labels) {
			if (l.k === 'term') places.push({ text: l.t.toUpperCase(), x: l.x, y: l.y, min: 0.085, max: 2.2, size: 12.5, weight: 800, track: 1.2 });
			else places.push({ text: l.t.replace('Terminal ', ''), x: l.x, y: l.y, min: 0.55, max: 9, size: 11, weight: 700, track: 0.6 });
		}
		for (const r of map.runways) {
			const ux = (r.b[0] - r.a[0]) / r.len;
			const uy = (r.b[1] - r.a[1]) / r.len;
			places.push({ text: r.lo, x: r.a[0] - ux * 95, y: r.a[1] - uy * 95, min: 0.085, max: 0.75, chip: true });
			places.push({ text: r.hi, x: r.b[0] + ux * 95, y: r.b[1] + uy * 95, min: 0.085, max: 0.75, chip: true });
		}
		for (const st of map.stations) {
			const name = st.n.replace('Bandara Soekarno-Hatta', 'Stasiun Bandara');
			places.push({ text: st.k === 'l' ? `Kalayang ${name}` : 'Kereta Bandara', x: st.x, y: st.y - (st.k === 'l' ? 16 : 52), min: 0.8, max: 9, size: 10.5, weight: 600, track: 0.2, soft: true });
		}
		const centre = (list) => (list.length ? [list.reduce((a, p) => a + p[0], 0) / list.length, list.reduce((a, p) => a + p[1], 0) / list.length] : null);
		const hangars = centre(map.buildings.filter((b) => b.k === 'hangar').map((b) => [b.p[0] / 10, b.p[1] / 10]));
		if (hangars) places.push({ text: 'GMF AEROASIA', x: hangars[0], y: hangars[1] + 40, min: 0.2, max: 2.2, size: 10.5, weight: 700, track: 1, soft: true });
		const cargo = centre(map.stands.filter((s) => s.zone === 'CARGO').map((s) => [s.x, s.y]));
		if (cargo) places.push({ text: 'CARGO', x: cargo[0], y: cargo[1] + 70, min: 0.2, max: 2.2, size: 10.5, weight: 700, track: 1, soft: true });
		this.places = places;
	}

	drawPlaces(ctx, night) {
		const { view } = this;
		const dark = night > 0.5;
		ctx.save();
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.lineJoin = 'round';
		for (const p of this.places || []) {
			if (view.scale < p.min || view.scale > p.max) continue;
			const [x, y] = view.toScreen(p.x, p.y, p.chip ? 0 : 14);
			if (x < -80 || y < -20 || x > view.w + 80 || y > view.h + 20) continue;
			if (p.chip) {
				ctx.font = '700 10px ui-sans-serif, system-ui, sans-serif';
				const w = ctx.measureText(p.text).width + 9;
				ctx.beginPath();
				ctx.roundRect(x - w / 2, y - 7.5, w, 15, 3);
				ctx.fillStyle = dark ? 'rgb(240 244 250 / 0.85)' : 'rgb(46 53 62 / 0.86)';
				ctx.fill();
				ctx.fillStyle = dark ? '#1a2230' : '#fff';
				ctx.fillText(p.text, x, y + 0.5);
				continue;
			}
			ctx.font = `${p.weight} ${p.size}px ui-sans-serif, system-ui, sans-serif`;
			if ('letterSpacing' in ctx) ctx.letterSpacing = `${p.track}px`;
			ctx.strokeStyle = dark ? 'rgb(14 20 34 / 0.85)' : 'rgb(255 255 255 / 0.88)';
			ctx.lineWidth = 3.4;
			ctx.strokeText(p.text, x, y);
			ctx.fillStyle = dark ? (p.soft ? '#b9c4d6' : '#eef2f8') : p.soft ? '#55606c' : '#2b3644';
			ctx.fillText(p.text, x, y);
		}
		if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
		ctx.restore();
	}

	/** Gathers what is on screen this frame, far side of the map first. */
	collect() {
		const { view } = this;
		const list = [];
		const margin = 160;
		const consider = (f) => {
			const [sx, sy] = view.toScreen(f.x, f.y, f.alt);
			const [gx, gy] = view.toScreen(f.x, f.y, 0);
			f.sx = sx;
			f.sy = sy;
			const on = (x, y) => x > -margin && y > -margin && x < view.w + margin && y < view.h + margin;
			if (!on(sx, sy) && !on(gx, gy)) return;
			const still = STILL.has(f.phase);
			const want = swell(view.scale, !still);
			f.swell = f.swell == null ? want : f.swell + (want - f.swell) * 0.08;
			// Beyond the bank of cloud an aircraft fades out, a little way past the rim.
			const [cx, cy, rx, ry] = this.clip;
			const rho = Math.hypot((f.x - cx) / rx, (f.y - cy) / ry);
			f.fade = Math.max(0, Math.min(1, (2.2 - rho) / 0.5));
			if (f.fade > 0.01) list.push(f);
		};
		if (this.showModel) for (const f of this.sim.flights.values()) consider(f);
		for (const p of this.live.visible(this.clip)) consider(p);
		list.sort((a, b) => (a.alt > 3) - (b.alt > 3) || (a.alt > 3 ? a.alt - b.alt : b.y - a.y));
		this.list = list;
		return list;
	}

	drawShadows(ctx) {
		for (const f of this.list) drawShadow(ctx, this.view, f, { swell: f.swell, alpha: f.fade });
	}

	/** Aircraft on the ground (airborne false) or in the air (true). */
	drawAircraft(ctx, airborne, time, dim = 0) {
		for (const f of this.list) {
			if (f.alt > 3 !== airborne) continue;
			drawAircraft(ctx, this.view, f, { swell: f.swell, alpha: f.fade < 1 ? f.fade : null, time });
			if (dim > 0.02) {
				// Night falls on the map by multiplying; for what flies above it, lay the dark on directly.
				ctx.save();
				ctx.globalAlpha = dim * f.fade;
				drawShadowOver(ctx, this.view, f);
				ctx.restore();
			}
		}
	}

	drawLamps(ctx, airborne, time, night) {
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		for (const f of this.list) {
			if (f.alt > 3 !== airborne || f.fade < 0.3) continue;
			drawLamps(ctx, this.view, f, time, night, { swell: f.swell });
		}
		ctx.restore();
	}

	/** The route the selected aircraft still has to taxi, as a dotted line on the pavement. */
	drawRoute(ctx, f) {
		const path = f?.path;
		if (!path || f.reverse) return;
		const { view } = this;
		ctx.save();
		ctx.beginPath();
		let started = false;
		for (let i = 0; i < path.pts.length; i++) {
			if (path.s[i] < f.s) continue;
			const [x, y] = view.toScreen(path.pts[i][0], path.pts[i][1]);
			if (!started) {
				const [fx, fy] = view.toScreen(f.x, f.y);
				ctx.moveTo(fx, fy);
				started = true;
			}
			ctx.lineTo(x, y);
		}
		ctx.lineJoin = 'round';
		ctx.lineCap = 'round';
		ctx.strokeStyle = 'rgb(255 255 255 / 0.9)';
		ctx.lineWidth = Math.max(2.5, 5 * view.scale);
		ctx.setLineDash([0.1, Math.max(7, 12 * view.scale)]);
		ctx.stroke();
		ctx.strokeStyle = 'rgb(13 124 134 / 0.95)';
		ctx.lineWidth = Math.max(1.4, 2.6 * view.scale);
		ctx.stroke();
		ctx.restore();
	}

	/** Callsign labels: always for what is moving, for parked aircraft only when zoomed in. */
	drawLabels(ctx, selected, time, night) {
		const { view } = this;
		const placed = [];
		this.labels = [];
		const ordered = this.list.slice().sort((a, b) => (b === selected) - (a === selected) || STILL.has(a.phase) - STILL.has(b.phase) || b.alt - a.alt);
		ctx.save();
		ctx.font = '600 11px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
		ctx.textBaseline = 'middle';
		for (const f of ordered) {
			const still = STILL.has(f.phase);
			if (f !== selected) {
				if (f.phase === 'stored' && view.scale < 1.6) continue;
				if (still && view.scale < 0.85) continue;
				if (f.fade < 0.5) continue;
			}
			const text = f.callsign || f.reg || '';
			if (!text) continue;
			const size = (Math.max(f.spec.len, f.spec.span) / 2) * view.scale * (f.swell || 1);
			const w = ctx.measureText(text).width + (f.live === true ? 24 : 15);
			const h = 18;
			let x = f.sx - w / 2;
			let y = f.sy - Math.min(size, 60) * 0.7 - h - 7;
			let ok = false;
			// Above the aircraft if there is room, else below, else nowhere (unless it is the selected one).
			for (const tryY of [y, f.sy + Math.min(size, 60) * 0.7 + 7]) {
				if (!placed.some((r) => x < r[0] + r[2] + 2 && x + w + 2 > r[0] && tryY < r[1] + r[3] + 2 && tryY + h + 2 > r[1])) {
					y = tryY;
					ok = true;
					break;
				}
			}
			if (!ok && f !== selected) continue;
			placed.push([x, y, w, h]);
			this.labels.push({ f, x, y, w, h });
			const sel = f === selected;
			ctx.globalAlpha = Math.min(1, f.fade * 1.4);
			ctx.beginPath();
			ctx.roundRect(x, y, w, h, 9);
			ctx.fillStyle = sel ? 'rgb(13 124 134 / 0.96)' : night > 0.5 ? 'rgb(16 22 36 / 0.78)' : 'rgb(24 33 46 / 0.8)';
			ctx.fill();
			if (sel) {
				ctx.strokeStyle = '#fff';
				ctx.lineWidth = 1.5;
				ctx.stroke();
			}
			let tx = x + 7;
			if (f.live === true) {
				// A real aircraft: a green lamp that beats with each report from the receivers.
				const beat = 0.55 + 0.45 * Math.sin(time * 4 + (f.seed || 0));
				ctx.beginPath();
				ctx.arc(x + 9, y + h / 2, 3.2, 0, Math.PI * 2);
				ctx.fillStyle = `rgb(74 222 128 / ${0.6 + beat * 0.4})`;
				ctx.fill();
				tx = x + 16;
			} else {
				ctx.beginPath();
				ctx.roundRect(x + 4, y + 4, 3, h - 8, 1.5);
				ctx.fillStyle = liveryFor(f.airline).tail === '#f3f1ec' ? liveryFor(f.airline).accent : liveryFor(f.airline).tail;
				ctx.fill();
				tx = x + 10;
			}
			ctx.fillStyle = '#fff';
			ctx.fillText(text, tx, y + h / 2 + 0.5);
		}
		ctx.restore();
		ctx.globalAlpha = 1;
	}

	/** A ring round the selected aircraft. */
	drawSelection(ctx, f, time) {
		if (!f || f.sx == null) return;
		const { view } = this;
		const r = Math.max(16, (Math.max(f.spec.len, f.spec.span) / 2) * view.scale * (f.swell || 1) + 7);
		ctx.save();
		ctx.beginPath();
		ctx.arc(f.sx, f.sy, r, 0, Math.PI * 2);
		ctx.strokeStyle = 'rgb(255 255 255 / 0.95)';
		ctx.lineWidth = 3.4;
		ctx.stroke();
		ctx.strokeStyle = '#0d7c86';
		ctx.lineWidth = 1.8;
		ctx.setLineDash([6, 5]);
		ctx.lineDashOffset = -time * 12;
		ctx.stroke();
		ctx.restore();
	}

	/** The aircraft under a point of the screen: labels first, then the aircraft themselves, nearest first. */
	pick(px, py) {
		for (const l of this.labels) if (px >= l.x && px <= l.x + l.w && py >= l.y && py <= l.y + l.h) return l.f;
		let best = null;
		let bd = Infinity;
		for (const f of this.list) {
			if (!hit(this.view, f, px, py, f.swell || 1)) continue;
			const d = Math.hypot(px - f.sx, py - f.sy);
			if (d < bd) {
				bd = d;
				best = f;
			}
		}
		return best;
	}
}

function drawShadowOver(ctx, view, f) {
	// The silhouette laid exactly over the aircraft.
	const saved = { x: f.x, y: f.y, alt: f.alt };
	const lift = f.alt * 0.62;
	const fake = { ...f, x: f.x - 1.2, y: f.y + 1.4 + lift, alt: 0 };
	const k = 1 + Math.min(0.5, saved.alt / 2400);
	const a = ctx.globalAlpha;
	// drawShadow sets its own alpha from altitude; scale ours to match what it will apply.
	drawShadow(ctx, view, fake, { swell: (f.swell || 1) * k, alpha: a / 0.26 });
}
