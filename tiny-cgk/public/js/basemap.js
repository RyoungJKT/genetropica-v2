// The still part of the picture: land, water, pavement, markings, roads and buildings, drawn once
// into tiles per zoom level and then only composited. The night's lamps are a second set of tiles.

/** One metre of height moves a roof this many metres up the screen. */
export const LIFT = 0.62;

export const PALETTE = {
	land: '#dfe2c0',
	residential: '#e9e0cc',
	industrial: '#ddd9cf',
	farm: '#c6d894',
	farmLine: 'rgb(120 150 70 / 0.16)',
	bare: '#d9cba9',
	cemetery: '#c3d6a4',
	airfield: '#a4cc7b',
	grass: '#b3d684',
	wood: '#7fb26b',
	pitch: '#8fc46c',
	parking: '#d5d2c8',
	water: '#63b3c4',
	waterEdge: '#4d9fb2',
	apron: '#e6dfcf',
	apronEdge: '#cfc6b2',
	asphalt: '#59616a',
	shoulder: '#8a9096',
	runway: '#434a52',
	paint: '#f3f1ea',
	taxiLine: '#f0bd2b',
	standLine: '#f3d36a',
	road: '#fbf8f0',
	roadCase: '#c4b99f',
	toll: '#f6cf7c',
	tollCase: '#c79a45',
	rail: '#6b6f76',
	viaduct: '#d7dadc',
	viaductEdge: '#a9aeb3',
	shadow: 'rgb(52 44 72 / 0.22)',
	tree: '#5e9f58',
	treeLight: '#7dba6a',
};

const HOUSE_ROOFS = ['#c96c48', '#bb5d3d', '#d27f58', '#a8543a', '#c98f66', '#b9673f', '#cf7650', '#9aa3aa', '#7f97ab', '#c2b59c'];
const SHED_ROOFS = ['#cfd6da', '#bcc7ce', '#a9bccb', '#d9d5c8', '#b7c9c4', '#8fb0c9'];
const BLOCK_ROOFS = ['#d9d4c8', '#cfc8ba', '#c5ccd0', '#e3ddd0'];

/** A small deterministic hash, for giving each roof its own tile colour. */
function hash(i) {
	let x = (i + 1) * 2654435761;
	x ^= x >>> 15;
	x = Math.imul(x, 2246822519);
	x ^= x >>> 13;
	return (x >>> 0) / 4294967296;
}

function shade(hex, f) {
	const n = parseInt(hex.slice(1), 16);
	const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(f <= 1 ? v * f : v + (255 - v) * (f - 1)))));
	return `rgb(${c[0]} ${c[1]} ${c[2]})`;
}

function toMetres(flat) {
	const a = new Float32Array(flat.length);
	for (let i = 0; i < flat.length; i++) a[i] = flat[i] / 10;
	return a;
}

function bboxOf(p, box = [Infinity, Infinity, -Infinity, -Infinity]) {
	for (let i = 0; i < p.length; i += 2) {
		if (p[i] < box[0]) box[0] = p[i];
		if (p[i] > box[2]) box[2] = p[i];
		if (p[i + 1] < box[1]) box[1] = p[i + 1];
		if (p[i + 1] > box[3]) box[3] = p[i + 1];
	}
	return box;
}

function signedArea(p) {
	let a = 0;
	for (let i = 0, n = p.length; i < n; i += 2) {
		const j = (i + 2) % n;
		a += p[i] * p[j + 1] - p[j] * p[i + 1];
	}
	return a / 2;
}

/** Features with a bounding box, found again by tile through a coarse grid. */
class Layer {
	constructor(items, cell = 500) {
		this.items = items;
		this.cell = cell;
		this.grid = new Map();
		this.stamp = new Uint32Array(items.length);
		this.tick = 0;
		items.forEach((it, i) => {
			const b = it.box;
			for (let cx = Math.floor(b[0] / cell); cx <= Math.floor(b[2] / cell); cx++) {
				for (let cy = Math.floor(b[1] / cell); cy <= Math.floor(b[3] / cell); cy++) {
					const k = cx * 4096 + cy;
					let list = this.grid.get(k);
					if (!list) this.grid.set(k, (list = []));
					list.push(i);
				}
			}
		});
	}

	/** The features whose boxes meet the box, in their original (painting) order. */
	query(x0, y0, x1, y1) {
		const { cell, items } = this;
		const tick = ++this.tick;
		const found = [];
		for (let cx = Math.floor(x0 / cell); cx <= Math.floor(x1 / cell); cx++) {
			for (let cy = Math.floor(y0 / cell); cy <= Math.floor(y1 / cell); cy++) {
				const list = this.grid.get(cx * 4096 + cy);
				if (!list) continue;
				for (const i of list) {
					if (this.stamp[i] === tick) continue;
					this.stamp[i] = tick;
					const b = items[i].box;
					if (b[2] >= x0 && b[0] <= x1 && b[3] >= y0 && b[1] <= y1) found.push(i);
				}
			}
		}
		found.sort((a, b) => a - b);
		return found.map((i) => items[i]);
	}
}

function trace(ctx, p, close) {
	ctx.moveTo(p[0], p[1]);
	for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
	if (close) ctx.closePath();
}

export class BaseMap {
	constructor(data) {
		this.data = data;
		const poly = (raw) => {
			const rings = (Array.isArray(raw[0]) ? raw : [raw]).map(toMetres);
			return { rings, box: bboxOf(rings[0]) };
		};
		this.areas = {};
		for (const [name, list] of Object.entries(data.areas)) this.areas[name] = new Layer(list.map(poly), 800);
		const line = (r) => ({ ...r, p: toMetres(r.p), box: bboxOf(toMetres(r.p)) });
		this.roads = new Layer(data.roads.map(line));
		this.rails = new Layer(data.rails.map(line));
		this.waterways = new Layer(data.waterways.map(line));
		this.taxiways = new Layer(data.taxiways.map(line));
		this.jetbridges = new Layer(data.jetbridges.map((p) => line({ p })));
		this.buildings = new Layer(
			data.buildings.map((b, i) => {
				let p = toMetres(b.p);
				// The last point repeats the first; keep rings open and anticlockwise.
				if (p.length >= 4 && p[0] === p[p.length - 2] && p[1] === p[p.length - 1]) p = p.subarray(0, p.length - 2);
				if (signedArea(p) < 0) {
					const q = new Float32Array(p.length);
					for (let k = 0; k < p.length; k += 2) {
						q[k] = p[p.length - 2 - k];
						q[k + 1] = p[p.length - 1 - k];
					}
					p = q;
				}
				const box = bboxOf(p);
				const lift = b.h * LIFT;
				return { k: b.k, h: b.h, n: b.n, p, holes: (b.i || []).map(toMetres), i, box: [box[0], box[1] - b.h * 0.5, box[2] + b.h * 0.5, box[3] + lift], foot: box };
			}),
			400,
		);
		const trees = [];
		for (let i = 0; i < data.trees.length; i += 2) {
			const x = data.trees[i] / 10;
			const y = data.trees[i + 1] / 10;
			trees.push({ x, y, r: 3.2 + hash(i) * 2.6, box: [x - 8, y - 8, x + 8, y + 12] });
		}
		this.trees = new Layer(trees, 400);
		this.stands = new Layer(
			data.stands.map((s) => {
				const p = new Float32Array(s.path.length * 2);
				s.path.forEach((n, k) => {
					p[k * 2] = data.graph.nodes[n * 2] / 10;
					p[k * 2 + 1] = data.graph.nodes[n * 2 + 1] / 10;
				});
				return { ...s, p, box: bboxOf(p) };
			}),
		);
		this.runways = data.runways;
		this.stopways = data.stopways.map(toMetres);
		this.lamps = this.#lamps();
	}

	/**
	 * Paints one tile. `s` is device pixels per metre; the tile's top-left corner is the world point
	 * (x0, y1), and y grows up in the world, so the context is flipped.
	 */
	drawTile(ctx, size, s, x0, y1, detail) {
		const span = size / s;
		const x1 = x0 + span;
		const y0 = y1 - span;
		const P = PALETTE;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.fillStyle = P.land;
		ctx.fillRect(0, 0, size, size);
		ctx.setTransform(s, 0, 0, -s, -x0 * s, y1 * s);
		ctx.lineJoin = 'round';
		ctx.lineCap = 'round';
		const m = 60; // metres of margin, for strokes and roofs that reach in from outside
		const q = (layer, margin = m) => layer.query(x0 - margin, y0 - margin, x1 + margin, y1 + margin);
		const fillAreas = (name, colour, stroke, width) => {
			const layer = this.areas[name];
			if (!layer) return;
			const list = q(layer);
			if (!list.length) return;
			ctx.beginPath();
			for (const a of list) for (const r of a.rings) trace(ctx, r, true);
			ctx.fillStyle = colour;
			ctx.fill('evenodd');
			if (stroke) {
				ctx.strokeStyle = stroke;
				ctx.lineWidth = width;
				ctx.stroke();
			}
		};

		fillAreas('residential', P.residential);
		fillAreas('industrial', P.industrial);
		fillAreas('bare', P.bare);
		fillAreas('farm', P.farm);
		if (detail > 0.35) this.#furrows(ctx, q(this.areas.farm || new Layer([])), x0, y0, x1, y1);
		fillAreas('cemetery', P.cemetery);
		fillAreas('aerodrome', P.airfield);
		fillAreas('grass', P.grass);
		fillAreas('wood', P.wood);
		fillAreas('pitch', P.pitch, 'rgb(255 255 255 / 0.5)', 0.6);
		fillAreas('parking', P.parking);
		fillAreas('water', P.water, P.waterEdge, 1.2);

		// Rivers, canals and the airport's drains.
		const waterways = q(this.waterways);
		for (const [colour, extra] of [[P.waterEdge, 2.4], [P.water, 0]]) {
			for (const w of waterways) {
				if (w.w < 4 && detail < 0.3) continue;
				ctx.beginPath();
				trace(ctx, w.p);
				ctx.strokeStyle = colour;
				ctx.lineWidth = w.w + extra;
				ctx.stroke();
			}
		}

		const roads = q(this.roads);
		this.#roads(ctx, roads.filter((r) => !r.b), detail, false);

		// Ground-level railway: the airport line and its yard.
		const rails = q(this.rails);
		for (const r of rails) {
			if (r.k !== 'r') continue;
			ctx.beginPath();
			trace(ctx, r.p);
			ctx.strokeStyle = '#b9b3a6';
			ctx.lineWidth = 5.5;
			ctx.stroke();
			ctx.strokeStyle = P.rail;
			ctx.lineWidth = 1.6;
			ctx.setLineDash([]);
			ctx.stroke();
			if (detail > 0.5) {
				ctx.strokeStyle = 'rgb(70 60 50 / 0.55)';
				ctx.lineWidth = 3.6;
				ctx.lineCap = 'butt';
				ctx.setLineDash([0.7, 2.3]);
				ctx.stroke();
				ctx.setLineDash([]);
				ctx.lineCap = 'round';
			}
		}

		fillAreas('platform', '#cfcac0', '#aaa493', 0.5);
		// The mapped aprons are often only the pads at the stop bars: pave along every lead-in line too.
		// Outlines first, then the fills, so that only the outer edge of the whole pavement shows.
		const stands = q(this.stands, 90);
		const paveStands = (width, colour) => {
			ctx.beginPath();
			for (const st of stands) trace(ctx, st.p);
			ctx.strokeStyle = colour;
			ctx.lineWidth = width;
			ctx.stroke();
		};
		paveStands(50, P.apronEdge);
		fillAreas('apron', P.apronEdge, P.apronEdge, 2.6);
		paveStands(47.4, P.apron);
		fillAreas('apron', P.apron);

		// Taxiways: shoulders, then asphalt. Taxilanes on the aprons are only a painted line.
		const taxiways = q(this.taxiways);
		const band = (width, colour) => {
			ctx.beginPath();
			for (const t of taxiways) if (!t.ap && !t.b) trace(ctx, t.p);
			ctx.strokeStyle = colour;
			ctx.lineWidth = width;
			ctx.stroke();
		};
		band(38, P.shoulder);
		for (const p of this.stopways) {
			ctx.beginPath();
			trace(ctx, p);
			ctx.lineCap = 'butt';
			ctx.strokeStyle = P.shoulder;
			ctx.lineWidth = 60;
			ctx.stroke();
			ctx.lineCap = 'round';
		}
		band(25, P.asphalt);
		for (const r of this.runways) this.#runway(ctx, r, detail);

		// Painted lines.
		ctx.beginPath();
		for (const t of taxiways) if (!t.b) trace(ctx, t.p);
		ctx.strokeStyle = P.taxiLine;
		ctx.lineWidth = Math.max(0.9, 0.9 / (detail * 1.4));
		ctx.stroke();
		if (detail > 0.22) {
			ctx.beginPath();
			for (const st of stands) trace(ctx, st.p);
			ctx.strokeStyle = P.standLine;
			ctx.lineWidth = Math.max(0.6, 0.5 / detail);
			ctx.stroke();
			if (detail > 0.6) {
				ctx.beginPath();
				for (const st of stands) {
					const c = Math.cos(st.hdg);
					const sn = Math.sin(st.hdg);
					ctx.moveTo(st.x - sn * 4, st.y + c * 4);
					ctx.lineTo(st.x + sn * 4, st.y - c * 4);
				}
				ctx.strokeStyle = P.paint;
				ctx.lineWidth = 0.7;
				ctx.stroke();
			}
		}
		fillAreas('helipad', '#8d949a', P.paint, 0.8);

		// Shadows of everything that stands up.
		const buildings = q(this.buildings, 90);
		const trees = detail > 0.28 ? q(this.trees) : [];
		if (detail > 0.2) {
			ctx.beginPath();
			for (const b of buildings) {
				if (b.k === 'roof' && detail < 0.5) continue;
				// Zoomed out, a house's shadow is under a pixel: only the big buildings throw one.
				if (detail < 0.45 && b.h < 8) continue;
				const dx = b.h * 0.42;
				const dy = -b.h * 0.36;
				const p = b.p;
				const n = p.length;
				ctx.moveTo(p[0] + dx, p[1] + dy);
				for (let i = 2; i < n; i += 2) ctx.lineTo(p[i] + dx, p[i + 1] + dy);
				ctx.closePath();
				// The sides swept between the footprint and its shadow, each wound the same way as the footprint.
				for (let i = 0; i < n; i += 2) {
					const j = (i + 2) % n;
					const cross = (p[j] - p[i]) * dy - (p[j + 1] - p[i + 1]) * dx;
					if (cross > 0) {
						ctx.moveTo(p[i], p[i + 1]);
						ctx.lineTo(p[j], p[j + 1]);
						ctx.lineTo(p[j] + dx, p[j + 1] + dy);
						ctx.lineTo(p[i] + dx, p[i + 1] + dy);
					} else {
						ctx.moveTo(p[i], p[i + 1]);
						ctx.lineTo(p[i] + dx, p[i + 1] + dy);
						ctx.lineTo(p[j] + dx, p[j + 1] + dy);
						ctx.lineTo(p[j], p[j + 1]);
					}
					ctx.closePath();
				}
			}
			for (const t of trees) {
				ctx.moveTo(t.x + t.r * 1.5, t.y - t.r * 1.1);
				ctx.ellipse(t.x + t.r * 0.6, t.y - t.r * 1.1, t.r * 0.95, t.r * 0.7, 0, 0, Math.PI * 2);
			}
			ctx.fillStyle = P.shadow;
			ctx.fill('nonzero');
		}

		// Bridges and viaducts ride over the ground-level strokes.
		this.#roads(ctx, roads.filter((r) => r.b), detail, true);
		for (const t of taxiways) {
			if (!t.b) continue;
			ctx.lineCap = 'butt';
			for (const [w, c] of [[44, '#a7a294'], [38, P.shoulder], [25, P.asphalt], [0.9, P.taxiLine]]) {
				ctx.beginPath();
				trace(ctx, t.p);
				ctx.strokeStyle = c;
				ctx.lineWidth = w;
				ctx.stroke();
			}
			ctx.lineCap = 'round';
		}
		for (const pass of [0, 1]) {
			for (const r of rails) {
				if (r.k !== 'l') continue;
				ctx.beginPath();
				trace(ctx, r.p);
				if (pass === 0) {
					ctx.strokeStyle = P.viaductEdge;
					ctx.lineWidth = r.y ? 3.4 : 5.4;
				} else {
					ctx.strokeStyle = P.viaduct;
					ctx.lineWidth = r.y ? 2.4 : 4.2;
				}
				ctx.stroke();
				if (pass === 1 && detail > 0.5) {
					ctx.strokeStyle = '#8c9298';
					ctx.lineWidth = 0.5;
					ctx.stroke();
				}
			}
		}

		// Trees, then buildings from the far side of the map to the near side.
		for (const t of trees) {
			ctx.beginPath();
			ctx.arc(t.x, t.y + t.r * 0.5, t.r, 0, Math.PI * 2);
			ctx.fillStyle = P.tree;
			ctx.fill();
			if (detail > 0.7) {
				ctx.beginPath();
				ctx.arc(t.x - t.r * 0.25, t.y + t.r * 0.8, t.r * 0.55, 0, Math.PI * 2);
				ctx.fillStyle = P.treeLight;
				ctx.fill();
			}
		}
		if (detail < 0.55) {
			// Zoomed out there are thousands of houses to a tile: paint them a colour at a time.
			const houses = buildings.filter((b) => b.k === 'house');
			if (detail >= 0.3) {
				ctx.beginPath();
				for (const b of houses) {
					const p = b.p;
					const lift = b.h * LIFT;
					for (let i = 0; i < p.length; i += 2) {
						const j = (i + 2) % p.length;
						if (p[j] - p[i] <= 0) continue;
						ctx.moveTo(p[i], p[i + 1]);
						ctx.lineTo(p[j], p[j + 1]);
						ctx.lineTo(p[j], p[j + 1] + lift);
						ctx.lineTo(p[i], p[i + 1] + lift);
						ctx.closePath();
					}
				}
				ctx.fillStyle = '#d6cbb5';
				ctx.fill();
			}
			for (let c = 0; c < HOUSE_ROOFS.length; c++) {
				ctx.beginPath();
				let any = false;
				for (const b of houses) {
					if (Math.floor(hash(b.i) * HOUSE_ROOFS.length) !== c) continue;
					const p = b.p;
					const lift = b.h * LIFT;
					ctx.moveTo(p[0], p[1] + lift);
					for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1] + lift);
					ctx.closePath();
					any = true;
				}
				if (!any) continue;
				ctx.fillStyle = HOUSE_ROOFS[c];
				ctx.fill();
			}
			for (const b of buildings) if (b.k !== 'house') this.#building(ctx, b, detail);
		} else {
			for (const b of buildings) this.#building(ctx, b, detail);
		}

		// Jet bridges: glazed corridors from the piers to the aircraft doors.
		if (detail > 0.3) {
			const lift = 5 * LIFT;
			for (const [w, c] of [[4.2, '#7b8792'], [3, '#dfe6ea']]) {
				ctx.beginPath();
				for (const j of q(this.jetbridges)) {
					ctx.moveTo(j.p[0], j.p[1] + lift);
					for (let i = 2; i < j.p.length; i += 2) ctx.lineTo(j.p[i], j.p[i + 1] + lift);
				}
				ctx.lineCap = 'butt';
				ctx.strokeStyle = c;
				ctx.lineWidth = w;
				ctx.stroke();
				ctx.lineCap = 'round';
			}
		}
	}

	#furrows(ctx, farms, x0, y0, x1, y1) {
		if (!farms.length) return;
		ctx.save();
		ctx.beginPath();
		for (const a of farms) for (const r of a.rings) trace(ctx, r, true);
		ctx.clip('evenodd');
		ctx.beginPath();
		const step = 14;
		const start = Math.floor((x0 + y0 - 200) / step) * step;
		for (let c = start; c < x1 + y1 + 200; c += step) {
			ctx.moveTo(c - y0 + 100, y0 - 100);
			ctx.lineTo(c - y1 - 100, y1 + 100);
		}
		ctx.strokeStyle = PALETTE.farmLine;
		ctx.lineWidth = 2.2;
		ctx.stroke();
		ctx.restore();
	}

	#roads(ctx, roads, detail, bridge) {
		const P = PALETTE;
		// class: [width in metres, minimum detail to draw at]
		const spec = { f: [2.2, 0.75], l: [4.5, 0.3], v: [5, 0.26], r: [6.5, 0.16], t: [8.5, 0], s: [10, 0], p: [12, 0], m: [13, 0] };
		const order = ['f', 'l', 'v', 'r', 't', 's', 'p', 'm'];
		const grow = Math.max(1, 0.34 / detail); // keep the big roads readable when zoomed far out
		for (const pass of [0, 1]) {
			for (const k of order) {
				const [w, min] = spec[k];
				if (detail < min) continue;
				const big = 'tspm'.includes(k);
				ctx.beginPath();
				let any = false;
				for (const r of roads) {
					if (r.k !== k) continue;
					trace(ctx, r.p);
					any = true;
				}
				if (!any) continue;
				const width = big ? w * grow : w;
				if (pass === 0) {
					if (k === 'f') continue;
					ctx.strokeStyle = k === 'm' ? P.tollCase : bridge ? '#a89f8a' : P.roadCase;
					ctx.lineWidth = width + (bridge ? 3.4 : big ? 2.2 : 1.4);
				} else {
					ctx.strokeStyle = k === 'm' ? P.toll : k === 'f' ? '#efe6d2' : P.road;
					ctx.lineWidth = width;
				}
				if (bridge) ctx.lineCap = 'butt';
				ctx.stroke();
				ctx.lineCap = 'round';
			}
		}
	}

	#runway(ctx, r, detail) {
		const P = PALETTE;
		const [ax, ay] = r.a;
		const [bx, by] = r.b;
		const len = Math.hypot(bx - ax, by - ay);
		const ang = Math.atan2(by - ay, bx - ax);
		ctx.save();
		ctx.translate(ax, ay);
		ctx.rotate(ang);
		const w = r.w;
		ctx.fillStyle = P.shoulder;
		ctx.fillRect(-4, -w / 2 - 7.5, len + 8, w + 15);
		ctx.fillStyle = P.runway;
		ctx.fillRect(0, -w / 2, len, w);
		// Rubber where the wheels come down.
		for (const from of [280, len - 820]) {
			const g = ctx.createLinearGradient(from, 0, from + 540, 0);
			g.addColorStop(0, 'rgb(20 22 26 / 0)');
			g.addColorStop(0.4, 'rgb(20 22 26 / 0.34)');
			g.addColorStop(1, 'rgb(20 22 26 / 0)');
			ctx.fillStyle = g;
			ctx.fillRect(from, -11, 540, 22);
		}
		ctx.fillStyle = P.paint;
		// Side stripes and centreline.
		ctx.fillRect(0, -w / 2 + 1.5, len, 0.9);
		ctx.fillRect(0, w / 2 - 2.4, len, 0.9);
		for (let x = 160; x < len - 160; x += 50) ctx.fillRect(x, -0.45, 30, 0.9);
		for (const end of [0, 1]) {
			ctx.save();
			if (end) {
				ctx.translate(len, 0);
				ctx.rotate(Math.PI);
			}
			// Threshold bars, aiming point and touchdown zone marks.
			for (let i = 0; i < 6; i++) {
				ctx.fillRect(6, 3 + i * 4.2, 30, 2.4);
				ctx.fillRect(6, -5.4 - i * 4.2, 30, 2.4);
			}
			ctx.fillRect(400, 9, 50, 8);
			ctx.fillRect(400, -17, 50, 8);
			for (const [x, n] of [[150, 3], [300, 2], [600, 2], [750, 1]]) {
				for (let i = 0; i < n; i++) {
					ctx.fillRect(x, 10 + i * 3.2, 22, 1.8);
					ctx.fillRect(x, -11.8 - i * 3.2, 22, 1.8);
				}
			}
			// The designator reads upright to a pilot on final, so its top points along the runway.
			const name = end ? r.hi : r.lo;
			const digits = name.replace(/[LRC]/, '');
			const side = name.replace(/\d+/, '');
			// Text runs to the pilot's right and its tops point down the runway; the letter sits nearer the threshold.
			ctx.save();
			ctx.transform(0, -1, -1, 0, side ? 69 : 46, 0);
			ctx.textAlign = 'center';
			ctx.textBaseline = 'alphabetic';
			ctx.font = '700 26px "Helvetica Neue", Arial, sans-serif';
			ctx.fillText(digits, 0, 0);
			if (side) ctx.fillText(side, 0, 27);
			ctx.restore();
			ctx.restore();
		}
		ctx.restore();
	}

	#building(ctx, b, detail) {
		const p = b.p;
		const n = p.length;
		const lift = b.h * LIFT;
		const r = hash(b.i);
		let roof;
		let wall = '#efe7d6';
		switch (b.k) {
			case 'house':
				roof = HOUSE_ROOFS[Math.floor(r * HOUSE_ROOFS.length)];
				break;
			case 'terminal':
				// Terminals 1 and 2 wear Javanese clay-tile roofs; Terminal 3 is glass and white steel.
				if (b.n && b.n.includes('3')) {
					roof = '#e7ecee';
					wall = '#8fc0cf';
				} else {
					roof = '#b5553c';
					wall = '#f1e6d2';
				}
				break;
			case 'hangar':
				roof = '#dfe6ea';
				wall = '#aab6bf';
				break;
			case 'shed':
				roof = SHED_ROOFS[Math.floor(r * SHED_ROOFS.length)];
				wall = '#d9dcd8';
				break;
			case 'roof':
				roof = r < 0.5 ? '#c9d3d8' : '#d8d2c2';
				break;
			case 'tank':
				roof = '#e4e6e1';
				wall = '#c9cdc8';
				break;
			case 'mosque':
				roof = '#5fa98b';
				wall = '#f4efe2';
				break;
			case 'tower':
				roof = '#e9e4d8';
				wall = '#d5cfc0';
				break;
			default:
				roof = BLOCK_ROOFS[Math.floor(r * BLOCK_ROOFS.length)];
				wall = '#e9e2d3';
		}
		if (detail < 0.2) {
			// Far out a roof is a pixel or two: just the lifted footprint.
			ctx.beginPath();
			ctx.moveTo(p[0], p[1] + lift);
			for (let i = 2; i < n; i += 2) ctx.lineTo(p[i], p[i + 1] + lift);
			ctx.closePath();
			ctx.fillStyle = roof;
			ctx.fill();
			return;
		}
		if (b.k === 'roof') {
			// A canopy on posts: no walls, a soft edge.
			ctx.beginPath();
			ctx.moveTo(p[0], p[1] + lift);
			for (let i = 2; i < n; i += 2) ctx.lineTo(p[i], p[i + 1] + lift);
			ctx.closePath();
			ctx.fillStyle = roof;
			ctx.fill();
			ctx.strokeStyle = shade(roof, 0.82);
			ctx.lineWidth = 0.35;
			ctx.stroke();
			return;
		}
		// Walls that face the viewer: the edges that run left to right on an anticlockwise ring.
		for (let i = 0; i < n; i += 2) {
			const j = (i + 2) % n;
			const dx = p[j] - p[i];
			const dy = p[j + 1] - p[i + 1];
			if (dx <= 0) continue;
			const len = Math.hypot(dx, dy);
			// Light comes from the upper left: walls turned to the right fall into shade.
			const f = 0.86 - 0.16 * (dy / len);
			ctx.beginPath();
			ctx.moveTo(p[i], p[i + 1]);
			ctx.lineTo(p[j], p[j + 1]);
			ctx.lineTo(p[j], p[j + 1] + lift);
			ctx.lineTo(p[i], p[i + 1] + lift);
			ctx.closePath();
			ctx.fillStyle = shade(wall, f);
			ctx.fill();
			if (b.k === 'terminal' && detail > 0.5 && b.h > 10) {
				// A band of glazing along the concourse.
				ctx.beginPath();
				ctx.moveTo(p[i], p[i + 1] + lift * 0.45);
				ctx.lineTo(p[j], p[j + 1] + lift * 0.45);
				ctx.strokeStyle = 'rgb(70 110 130 / 0.5)';
				ctx.lineWidth = lift * 0.22;
				ctx.lineCap = 'butt';
				ctx.stroke();
				ctx.lineCap = 'round';
			}
		}
		ctx.beginPath();
		ctx.moveTo(p[0], p[1] + lift);
		for (let i = 2; i < n; i += 2) ctx.lineTo(p[i], p[i + 1] + lift);
		ctx.closePath();
		for (const h of b.holes) {
			ctx.moveTo(h[0], h[1] + lift);
			for (let i = 2; i < h.length; i += 2) ctx.lineTo(h[i], h[i + 1] + lift);
			ctx.closePath();
		}
		ctx.fillStyle = roof;
		ctx.fill('evenodd');
		ctx.strokeStyle = shade(roof, 0.8);
		ctx.lineWidth = detail > 0.8 ? 0.3 : 0.5;
		ctx.stroke();

		if (detail > 0.55 && n === 8 && b.k === 'house') {
			// A gable: the far half of a four-cornered roof catches the light.
			const l01 = Math.hypot(p[2] - p[0], p[3] - p[1]);
			const l12 = Math.hypot(p[4] - p[2], p[5] - p[3]);
			const o = l01 >= l12 ? 0 : 2;
			const g = (k) => [p[(o + k * 2) % 8], p[(o + k * 2 + 1) % 8] + lift];
			const [a, bb, c, d] = [g(0), g(1), g(2), g(3)];
			const m1 = [(bb[0] + c[0]) / 2, (bb[1] + c[1]) / 2];
			const m2 = [(d[0] + a[0]) / 2, (d[1] + a[1]) / 2];
			const upper = (c[1] + d[1]) / 2 > (a[1] + bb[1]) / 2;
			ctx.beginPath();
			if (upper) {
				ctx.moveTo(m1[0], m1[1]);
				ctx.lineTo(c[0], c[1]);
				ctx.lineTo(d[0], d[1]);
				ctx.lineTo(m2[0], m2[1]);
			} else {
				ctx.moveTo(a[0], a[1]);
				ctx.lineTo(bb[0], bb[1]);
				ctx.lineTo(m1[0], m1[1]);
				ctx.lineTo(m2[0], m2[1]);
			}
			ctx.closePath();
			ctx.fillStyle = 'rgb(255 240 220 / 0.16)';
			ctx.fill();
		} else if (detail > 0.4 && (b.k === 'hangar' || b.k === 'shed' || (b.k === 'terminal' && b.n && b.n.includes('3'))) && b.foot[2] - b.foot[0] > 30) {
			// Standing seams on the big metal roofs.
			ctx.save();
			ctx.clip('evenodd');
			ctx.beginPath();
			const step = b.k === 'terminal' ? 14 : 7;
			for (let x = Math.ceil(b.foot[0] / step) * step; x < b.foot[2]; x += step) {
				ctx.moveTo(x, b.foot[1] + lift);
				ctx.lineTo(x, b.foot[3] + lift);
			}
			ctx.strokeStyle = 'rgb(60 80 95 / 0.13)';
			ctx.lineWidth = 0.5;
			ctx.stroke();
			ctx.restore();
		} else if (b.k === 'mosque' && detail > 0.5) {
			const cx = (b.foot[0] + b.foot[2]) / 2;
			const cy = (b.foot[1] + b.foot[3]) / 2 + lift;
			const rr = Math.min(b.foot[2] - b.foot[0], b.foot[3] - b.foot[1]) * 0.26;
			ctx.beginPath();
			ctx.arc(cx, cy + rr * 0.5, rr, 0, Math.PI * 2);
			ctx.fillStyle = '#3f8f76';
			ctx.fill();
			ctx.beginPath();
			ctx.arc(cx - rr * 0.3, cy + rr * 0.8, rr * 0.4, 0, Math.PI * 2);
			ctx.fillStyle = 'rgb(255 255 255 / 0.35)';
			ctx.fill();
		}
	}

	/** Where the lamps are, for the night tiles: [x, y, kind]. */
	#lamps() {
		const lamps = [];
		const add = (x, y, k) => lamps.push({ x, y, k, box: [x - 30, y - 30, x + 30, y + 30] });
		for (const r of this.runways) {
			const [ax, ay] = r.a;
			const [bx, by] = r.b;
			const len = Math.hypot(bx - ax, by - ay);
			const ux = (bx - ax) / len;
			const uy = (by - ay) / len;
			const at = (d, off) => [ax + ux * d - uy * off, ay + uy * d + ux * off];
			for (let d = 0; d <= len; d += 60) {
				const k = d < 600 || d > len - 600 ? 'amber' : 'white';
				add(...at(d, r.w / 2 + 2), k);
				add(...at(d, -r.w / 2 - 2), k);
			}
			for (let d = 30; d < len; d += 30) add(...at(d, 0), 'centre');
			for (let o = -r.w / 2; o <= r.w / 2; o += 5) {
				add(...at(-2, o), 'green');
				add(...at(len + 2, o), 'green');
			}
			// Approach lights: bars every 30 m for 900 m before each threshold, with a crossbar at 300 m.
			for (const [base, dir] of [[0, -1], [len, 1]]) {
				for (let d = 30; d <= 900; d += 30) {
					for (const o of d === 300 ? [-18, -13.5, -9, -4.5, 0, 4.5, 9, 13.5, 18] : [-3, 0, 3]) add(...at(base + dir * d, o), 'approach');
				}
			}
		}
		for (const t of this.taxiways.items) {
			let carry = 0;
			const p = t.p;
			for (let i = 0; i < p.length - 2; i += 2) {
				const dx = p[i + 2] - p[i];
				const dy = p[i + 3] - p[i + 1];
				const seg = Math.hypot(dx, dy);
				for (let d = carry; d < seg; d += 22) add(p[i] + (dx * d) / seg, p[i + 1] + (dy * d) / seg, t.ap ? 'apron' : 'taxi');
				carry = (carry - seg) % 22;
				if (carry < 0) carry += 22;
			}
		}
		for (const r of this.roads.items) {
			if (!'mps'.includes(r.k)) continue;
			const p = r.p;
			let carry = 0;
			for (let i = 0; i < p.length - 2; i += 2) {
				const dx = p[i + 2] - p[i];
				const dy = p[i + 3] - p[i + 1];
				const seg = Math.hypot(dx, dy);
				for (let d = carry; d < seg; d += 38) add(p[i] + (dx * d) / seg, p[i + 1] + (dy * d) / seg, 'street');
				carry = (carry - seg) % 38;
				if (carry < 0) carry += 38;
			}
		}
		for (const b of this.buildings.items) {
			const w = b.foot[2] - b.foot[0];
			const h = b.foot[3] - b.foot[1];
			const cx = (b.foot[0] + b.foot[2]) / 2;
			const cy = (b.foot[1] + b.foot[3]) / 2;
			if (b.k === 'house') {
				if (hash(b.i * 7 + 3) < 0.55) add(cx + (hash(b.i) - 0.5) * w * 0.5, cy + (hash(b.i + 9) - 0.5) * h * 0.5 + b.h * LIFT * 0.4, 'window');
			} else if (b.k === 'terminal' || b.k === 'block' || b.k === 'hangar') {
				// Lit along the outline: a lamp every 16 m of wall.
				const p = b.p;
				for (let i = 0; i < p.length; i += 2) {
					const j = (i + 2) % p.length;
					const seg = Math.hypot(p[j] - p[i], p[j + 1] - p[i + 1]);
					for (let d = 8; d < seg; d += 16) {
						add(p[i] + ((p[j] - p[i]) * d) / seg, p[i + 1] + ((p[j + 1] - p[i + 1]) * d) / seg + b.h * LIFT * 0.5, b.k === 'terminal' ? 'terminal' : 'window');
					}
				}
			}
		}
		for (const s of this.stands.items) add(s.x + Math.cos(s.hdg) * 22, s.y + Math.sin(s.hdg) * 22, 'flood');
		return new Layer(lamps, 500);
	}

	/** The night tile: only light, on black, to be added over the darkened map. */
	drawLights(ctx, size, s, x0, y1, detail) {
		const span = size / s;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, size, size);
		ctx.setTransform(s, 0, 0, -s, -x0 * s, y1 * s);
		ctx.globalCompositeOperation = 'lighter';
		const lamps = this.lamps.query(x0 - 40, y1 - span - 40, x0 + span + 40, y1 + 40);
		// kind: [core colour, core radius m, halo colour, halo radius m, minimum detail]
		const spec = {
			white: ['#fff6dc', 1.6, 'rgb(255 236 190 / 0.5)', 7, 0],
			amber: ['#ffd27a', 1.6, 'rgb(255 190 90 / 0.5)', 7, 0],
			centre: ['#ffffff', 0.8, 'rgb(255 255 255 / 0.35)', 3, 0.35],
			green: ['#8dffb0', 1.3, 'rgb(90 255 150 / 0.5)', 6, 0.2],
			approach: ['#fff2d0', 1.3, 'rgb(255 230 170 / 0.45)', 6, 0],
			taxi: ['#7dffa2', 0.9, 'rgb(80 255 140 / 0.42)', 4.5, 0.16],
			apron: ['#8cc8ff', 0.8, 'rgb(110 180 255 / 0.4)', 4, 0.3],
			street: ['#ffc070', 1.5, 'rgb(255 170 80 / 0.34)', 15, 0],
			window: ['#ffd9a0', 1.1, 'rgb(255 200 130 / 0.3)', 6, 0.14],
			terminal: ['#fff0c8', 1.4, 'rgb(255 226 170 / 0.4)', 11, 0],
			flood: ['#fff7e6', 0, 'rgb(255 240 215 / 0.4)', 52, 0.1],
		};
		const min = 0.7 / s; // never let a lamp fall below most of a pixel
		for (const pass of [0, 1]) {
			for (const l of lamps) {
				const sp = spec[l.k];
				if (detail < sp[4]) continue;
				if (pass === 0) {
					const r = sp[3];
					const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, r);
					g.addColorStop(0, sp[2]);
					g.addColorStop(1, 'rgb(0 0 0 / 0)');
					ctx.fillStyle = g;
					ctx.fillRect(l.x - r, l.y - r, r * 2, r * 2);
				} else if (sp[1]) {
					ctx.beginPath();
					ctx.arc(l.x, l.y, Math.max(sp[1], min), 0, Math.PI * 2);
					ctx.fillStyle = sp[0];
					ctx.fill();
				}
			}
		}
		ctx.globalCompositeOperation = 'source-over';
	}
}
