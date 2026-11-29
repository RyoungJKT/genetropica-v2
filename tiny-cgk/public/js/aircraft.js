// Aircraft as the map draws them: a plan view per type and livery, cached as a sprite, with the
// fin stood up at draw time so the airline's colour shows from above.
import { LIFT } from './basemap.js';
import { TYPES, liveryFor, typeSpec } from './data.js';

const sprites = new Map();

function shade(hex, f) {
	const n = parseInt(hex.slice(1), 16);
	const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(f <= 1 ? v * f : v + (255 - v) * (f - 1)))));
	return `rgb(${c[0]} ${c[1]} ${c[2]})`;
}

/** Draws the plan view, nose towards +x, centred on the origin, one unit per metre. */
function drawPlan(ctx, spec, livery, silhouette) {
	const { len, span, fus } = spec;
	const half = span / 2;
	const nose = len / 2;
	const tail = -len / 2;
	const fill = (c) => {
		ctx.fillStyle = silhouette ? '#000' : c;
		ctx.fill();
	};
	const wingGrey = '#d3d9de';

	if (spec.cls === 'heli') {
		ctx.beginPath();
		ctx.ellipse(1.5, 0, 3.6, 1.5, 0, 0, Math.PI * 2);
		fill(livery.body);
		ctx.beginPath();
		ctx.moveTo(-1, 0.5);
		ctx.lineTo(-6, 0.25);
		ctx.lineTo(-6, -0.25);
		ctx.lineTo(-1, -0.5);
		ctx.closePath();
		fill(livery.tail);
		if (!silhouette) {
			ctx.beginPath();
			ctx.ellipse(3.2, 0, 1.3, 1.0, 0, 0, Math.PI * 2);
			fill('#2f4a5e');
		}
		return;
	}

	const wing = (rootX, rootChord, tipChord, sweep, halfSpan, rootY) => {
		const tipX = rootX - Math.tan((sweep * Math.PI) / 180) * (halfSpan - rootY);
		for (const sgn of [1, -1]) {
			ctx.beginPath();
			ctx.moveTo(rootX + rootChord * 0.12, sgn * rootY * 0.4);
			ctx.lineTo(rootX, sgn * rootY);
			ctx.lineTo(tipX, sgn * halfSpan);
			ctx.lineTo(tipX - tipChord, sgn * halfSpan);
			// The trailing edge kinks at about a third of the span on a jet.
			if (sweep > 10) ctx.lineTo(rootX - rootChord * 0.86, sgn * (rootY + (halfSpan - rootY) * 0.32));
			ctx.lineTo(rootX - rootChord, sgn * rootY * 0.4);
			ctx.closePath();
			fill(wingGrey);
			if (!silhouette) {
				ctx.strokeStyle = 'rgb(60 75 90 / 0.25)';
				ctx.lineWidth = 0.12;
				ctx.stroke();
			}
		}
		return tipX;
	};

	// Tailplane. On a T-tail it sits at the very back, on top of the fin.
	const stabHalf = spec.stab / 2;
	const stabRoot = spec.ttail ? tail + len * 0.085 : tail + len * 0.125;
	const stabChord = len * (spec.ttail ? 0.07 : 0.095);
	if (!spec.ttail) wing(stabRoot, stabChord, stabChord * 0.42, spec.cls === 'prop' || spec.cls === 'light' ? 6 : 32, stabHalf, fus * 0.3);

	// Wings, with the engines hung ahead of the leading edge.
	if (spec.wing) {
		const [at, rootChord, tipChord, sweep] = spec.wing;
		const rootX = nose - len * at;
		const rootY = fus * 0.42;
		const tan = Math.tan((sweep * Math.PI) / 180);
		for (const [frac, elen, ewid] of spec.eng) {
			for (const sgn of [1, -1]) {
				const y = sgn * half * frac;
				const le = rootX - tan * (Math.abs(y) - rootY);
				const front = le + elen * (spec.prop ? 0.75 : 0.62);
				ctx.beginPath();
				ctx.roundRect(front - elen, y - ewid / 2, elen, ewid, ewid * 0.42);
				fill(livery.engine);
				if (!silhouette) {
					ctx.strokeStyle = 'rgb(40 50 60 / 0.35)';
					ctx.lineWidth = 0.14;
					ctx.stroke();
					if (!spec.prop) {
						ctx.beginPath();
						ctx.roundRect(front - elen * 0.2, y - ewid / 2, elen * 0.2, ewid, ewid * 0.4);
						fill('#b9c1c8');
					} else {
						// The propeller as the blur of its disc, seen edge on.
						ctx.beginPath();
						ctx.ellipse(front + 0.25, y, 0.28, spec.prop / 2, 0, 0, Math.PI * 2);
						fill('rgb(60 60 66 / 0.55)');
					}
				}
			}
		}
		const tipX = wing(rootX, rootChord, tipChord, sweep, half, rootY);
		if (!silhouette) {
			// Wingtips, in the airline's accent.
			for (const sgn of [1, -1]) {
				ctx.beginPath();
				ctx.moveTo(tipX + 0.2, sgn * (half - (spec.sharklet ? 1.3 : 0.7)));
				ctx.lineTo(tipX, sgn * half);
				ctx.lineTo(tipX - tipChord, sgn * half);
				ctx.lineTo(tipX - tipChord - 0.1, sgn * (half - (spec.sharklet ? 1.3 : 0.7)));
				ctx.closePath();
				fill(livery.accent);
			}
		}
	}

	// Rear-mounted engines.
	if (spec.rear) {
		const [at, elen, ewid] = spec.rear;
		const x = nose - len * at;
		for (const sgn of [1, -1]) {
			ctx.beginPath();
			ctx.roundRect(x - elen, sgn * (fus / 2 + ewid * 0.42) - ewid / 2, elen, ewid, ewid * 0.42);
			fill(livery.engine);
			if (!silhouette) {
				ctx.strokeStyle = 'rgb(40 50 60 / 0.35)';
				ctx.lineWidth = 0.12;
				ctx.stroke();
			}
		}
	}

	// Fuselage: a rounded nose, a long straight barrel, a tail cone.
	const r = fus / 2;
	const body = new Path2D();
	const noseLen = spec.nose || fus * 1.55;
	const coneFrom = tail + len * 0.3;
	body.moveTo(nose, 0);
	body.bezierCurveTo(nose - noseLen * 0.15, r * 0.75, nose - noseLen * 0.55, r, nose - noseLen, r);
	body.lineTo(coneFrom, r);
	body.quadraticCurveTo(tail + len * 0.1, r * 0.8, tail, r * 0.16);
	body.lineTo(tail, -r * 0.16);
	body.quadraticCurveTo(tail + len * 0.1, -r * 0.8, coneFrom, -r);
	body.lineTo(nose - noseLen, -r);
	body.bezierCurveTo(nose - noseLen * 0.55, -r, nose - noseLen * 0.15, -r * 0.75, nose, 0);
	body.closePath();
	if (silhouette) {
		ctx.fillStyle = '#000';
		ctx.fill(body);
		if (spec.ttail) wing(stabRoot, stabChord, stabChord * 0.5, 28, stabHalf, 0.2);
		return;
	}
	ctx.save();
	ctx.clip(body);
	ctx.fillStyle = livery.body;
	ctx.fillRect(tail, -r, len, fus);
	// The tail's paint wraps the rear fuselage, cut on a slant.
	if (livery.wrap > 0) {
		const from = tail + len * livery.wrap;
		ctx.beginPath();
		ctx.moveTo(tail - 1, -r - 1);
		ctx.lineTo(from + r * 1.2, -r - 1);
		ctx.lineTo(from - r * 1.2, r + 1);
		ctx.lineTo(tail - 1, r + 1);
		ctx.closePath();
		ctx.fillStyle = livery.tail;
		ctx.fill();
	}
	// Light along the crown, shade along the flanks.
	const g = ctx.createLinearGradient(0, -r, 0, r);
	g.addColorStop(0, 'rgb(20 30 50 / 0.2)');
	g.addColorStop(0.3, 'rgb(255 255 255 / 0.12)');
	g.addColorStop(0.5, 'rgb(255 255 255 / 0.2)');
	g.addColorStop(0.7, 'rgb(255 255 255 / 0.05)');
	g.addColorStop(1, 'rgb(20 30 50 / 0.26)');
	ctx.fillStyle = g;
	ctx.fillRect(tail, -r, len, fus);
	ctx.restore();
	ctx.strokeStyle = 'rgb(40 50 62 / 0.5)';
	ctx.lineWidth = 0.16;
	ctx.stroke(body);
	// Flight deck windows.
	ctx.beginPath();
	ctx.moveTo(nose - noseLen * 0.42, r * 0.62);
	ctx.quadraticCurveTo(nose - noseLen * 0.2, 0, nose - noseLen * 0.42, -r * 0.62);
	ctx.quadraticCurveTo(nose - noseLen * 0.5, 0, nose - noseLen * 0.42, r * 0.62);
	ctx.fillStyle = '#26323d';
	ctx.fill();
	if (spec.ttail) {
		wing(stabRoot, stabChord, stabChord * 0.5, 28, stabHalf, 0.2);
	}
}

/** The sprite for a type in a livery, at `ppm` pixels per metre. */
function sprite(type, airline, ppm, silhouette) {
	const key = `${type}|${airline}|${ppm}|${silhouette ? 's' : 'c'}`;
	let s = sprites.get(key);
	if (s) return s;
	const spec = typeSpec(type) || TYPES.A320;
	const size = Math.ceil((Math.max(spec.len, spec.span) + 4) * ppm);
	const c = document.createElement('canvas');
	c.width = c.height = size;
	const ctx = c.getContext('2d');
	ctx.translate(size / 2, size / 2);
	// Sprites point right; y is flipped so the plan is drawn as in the world (left wing up).
	ctx.scale(ppm, -ppm);
	drawPlan(ctx, spec, liveryFor(airline), silhouette);
	s = { canvas: c, size, ppm };
	sprites.set(key, s);
	return s;
}

function bucket(pxPerMetre) {
	for (const b of [0.75, 1.5, 3, 6, 10]) if (pxPerMetre <= b * 1.15) return b;
	return 10;
}

/** How much an aircraft is drawn larger than life, so it stays readable from far out. */
export function swell(scale, moving) {
	const want = moving ? 0.5 : 0.3;
	return Math.max(1, Math.min(moving ? 3.2 : 1.8, want / scale));
}

/**
 * Draws one aircraft. `f` has x, y (metres), alt (metres above the field), hdg (radians, anticlockwise
 * from +x), type, airline. The context is in CSS pixels.
 */
export function drawAircraft(ctx, view, f, opts = {}) {
	const spec = typeSpec(f.type) || TYPES.A320;
	const k = view.scale * (opts.swell ?? 1) * (1 + Math.min(0.5, f.alt / 2400));
	const ppm = bucket(k * view.dpr);
	const [sx, sy] = view.toScreen(f.x, f.y, f.alt);
	const s = sprite(f.type, f.airline, ppm, false);
	const d = (s.size / ppm) * k;
	ctx.save();
	ctx.translate(sx, sy);
	ctx.rotate(-f.hdg);
	if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
	ctx.drawImage(s.canvas, -d / 2, -d / 2, d, d);
	if (spec.cls === 'heli') {
		// The rotor: a faint disc and two blades going round.
		ctx.beginPath();
		ctx.arc(1.5 * k, 0, 5.5 * k, 0, Math.PI * 2);
		ctx.fillStyle = 'rgb(40 40 50 / 0.12)';
		ctx.fill();
		const a = (opts.time || 0) * 14;
		ctx.strokeStyle = 'rgb(40 40 50 / 0.6)';
		ctx.lineWidth = Math.max(0.6, 0.3 * k);
		ctx.beginPath();
		ctx.moveTo(1.5 * k + Math.cos(a) * 5.5 * k, Math.sin(a) * 5.5 * k);
		ctx.lineTo(1.5 * k - Math.cos(a) * 5.5 * k, -Math.sin(a) * 5.5 * k);
		ctx.stroke();
	}
	ctx.restore();

	// The fin, stood up: its foot runs along the tail cone, its top is lifted up the screen.
	if (spec.cls !== 'heli') {
		const livery = liveryFor(f.airline);
		const cos = Math.cos(f.hdg);
		const sin = -Math.sin(f.hdg);
		const along = (m) => [sx + cos * m * k, sy + sin * m * k];
		const tail = -spec.len / 2;
		const root = spec.len * 0.15;
		const up = spec.fin * LIFT * k * 1.25;
		const b0 = along(tail + spec.len * 0.035);
		const b1 = along(tail + spec.len * 0.035 + root);
		const t0 = along(tail - spec.len * 0.012);
		const t1 = along(tail - spec.len * 0.012 + root * 0.42);
		ctx.beginPath();
		ctx.moveTo(b0[0], b0[1]);
		ctx.lineTo(b1[0], b1[1]);
		ctx.lineTo(t1[0], t1[1] - up);
		ctx.lineTo(t0[0], t0[1] - up);
		ctx.closePath();
		if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
		ctx.fillStyle = livery.tail;
		ctx.fill();
		ctx.strokeStyle = shade(livery.tail, 0.72);
		ctx.lineWidth = Math.max(0.5, 0.22 * k);
		ctx.lineJoin = 'round';
		ctx.stroke();
		ctx.globalAlpha = 1;
	}
}

/** The shadow on the ground under an aircraft: further off and softer the higher it flies. */
export function drawShadow(ctx, view, f, opts = {}) {
	const k = view.scale * (opts.swell ?? 1);
	const ppm = bucket(k * view.dpr);
	const s = sprite(f.type, f.airline, ppm, true);
	const d = (s.size / ppm) * k;
	const [sx, sy] = view.toScreen(f.x + 1.2 + f.alt * 0.25, f.y - 1.4 - f.alt * 0.2);
	ctx.save();
	ctx.translate(sx, sy);
	ctx.rotate(-f.hdg);
	ctx.globalAlpha = (opts.alpha ?? 1) * Math.max(0.05, 0.26 - f.alt / 2600);
	ctx.drawImage(s.canvas, -d / 2, -d / 2, d, d);
	ctx.restore();
}

/** Navigation lights, beacon and strobes, added over the night. */
export function drawLamps(ctx, view, f, time, night, opts = {}) {
	const spec = typeSpec(f.type) || TYPES.A320;
	const k = view.scale * (opts.swell ?? 1) * (1 + Math.min(0.5, f.alt / 2400));
	const [sx, sy] = view.toScreen(f.x, f.y, f.alt);
	const cos = Math.cos(f.hdg);
	const sin = -Math.sin(f.hdg);
	const at = (fwd, left) => [sx + (cos * fwd + sin * left) * k, sy + (sin * fwd - cos * left) * k];
	const glow = (p, r, colour, a) => {
		const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
		g.addColorStop(0, colour.replace('A', String(a)));
		g.addColorStop(1, colour.replace('A', '0'));
		ctx.fillStyle = g;
		ctx.fillRect(p[0] - r, p[1] - r, r * 2, r * 2);
	};
	const half = spec.span / 2;
	const tipX = spec.wing ? spec.len / 2 - spec.len * spec.wing[0] - Math.tan((spec.wing[3] * Math.PI) / 180) * half : 0;
	const base = Math.max(2.2, 4 * k);
	const phase = (time + (f.seed || 0)) % 1.25;
	if (f.lights !== 'off') {
		if (night > 0.05) {
			glow(at(tipX, half), base, 'rgb(255 60 60 / A)', 0.9 * night);
			glow(at(tipX, -half), base, 'rgb(60 255 120 / A)', 0.9 * night);
			glow(at(-spec.len / 2, 0), base * 0.8, 'rgb(255 255 255 / A)', 0.7 * night);
		}
		// The red beacon turns whenever the engines do.
		if (f.lights !== 'parked') {
			const beat = (time * 1.1 + (f.seed || 0)) % 1;
			if (beat < 0.16) glow(at(spec.len * 0.05, 0), base * (1.2 + night), 'rgb(255 40 40 / A)', 0.55 + 0.4 * night);
		}
		if (f.lights === 'runway' || f.lights === 'air') {
			if (phase < 0.05 || (phase > 0.12 && phase < 0.17)) {
				glow(at(tipX, half), base * (1.6 + night * 1.6), 'rgb(255 255 255 / A)', 0.7 + 0.3 * night);
				glow(at(tipX, -half), base * (1.6 + night * 1.6), 'rgb(255 255 255 / A)', 0.7 + 0.3 * night);
			}
			// Landing lights: a pool thrown ahead of the nose.
			if (night > 0.15 && f.alt < 900) {
				const reach = (60 + f.alt * 0.25) * k;
				const p = at(spec.len / 2 + reach * 0.5 / k, 0);
				ctx.save();
				ctx.translate(p[0], p[1] + f.alt * LIFT * view.scale * 0.0);
				ctx.rotate(-f.hdg);
				const g = ctx.createRadialGradient(-reach * 0.5, 0, 0, 0, 0, reach * 0.9);
				g.addColorStop(0, `rgb(255 250 225 / ${0.55 * night})`);
				g.addColorStop(1, 'rgb(255 250 225 / 0)');
				ctx.fillStyle = g;
				ctx.beginPath();
				ctx.moveTo(-reach * 0.55, 0);
				ctx.lineTo(reach * 0.6, -reach * 0.3);
				ctx.lineTo(reach * 0.6, reach * 0.3);
				ctx.closePath();
				ctx.fill();
				ctx.restore();
			}
		} else if (f.lights === 'taxi' && night > 0.15) {
			glow(at(spec.len / 2 + 6, 0), 16 * k, 'rgb(255 250 225 / A)', 0.3 * night);
		}
	}
}

/** Whether the screen point falls on the aircraft (generously, for fingers). */
export function hit(view, f, px, py, grow = 1) {
	const spec = typeSpec(f.type) || TYPES.A320;
	const [sx, sy] = view.toScreen(f.x, f.y, f.alt);
	const r = Math.max(13, (Math.max(spec.len, spec.span) / 2) * view.scale * grow);
	return Math.hypot(px - sx, py - sy) <= r;
}
