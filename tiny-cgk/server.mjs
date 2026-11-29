#!/usr/bin/env node
// Tiny CGK's server: the static site, and two small proxies for the live feeds the browser cannot
// call itself (they send no CORS headers). No dependencies; needs Node 18 or newer.
//
//   node server.mjs            # http://localhost:8080
//   PORT=3000 node server.mjs
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = resolve(fileURLToPath(new URL('./public', import.meta.url)));
const PORT = Number(process.env.PORT || 8080);
const AIRPORT = { lat: -6.1256, lon: 106.6558 };
const RADIUS_NM = 40;
const UA = 'tiny-cgk/0.1 (hobby airport model)';

const TYPES = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.mjs': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.webp': 'image/webp',
	'.ico': 'image/x-icon',
	'.txt': 'text/plain; charset=utf-8',
	'.webmanifest': 'application/manifest+json',
};

/** Caches one upstream answer for `ttl` ms and shares a request in flight, so visitors never multiply calls. */
function cached(ttl, load) {
	let value = null;
	let at = 0;
	let flight = null;
	return async () => {
		if (value && Date.now() - at < ttl) return value;
		if (!flight) {
			flight = load()
				.then((v) => {
					value = v;
					at = Date.now();
					return v;
				})
				.catch((err) => {
					// Serve the last good answer for a while when the feed stumbles.
					if (value && Date.now() - at < ttl * 20) return { ...value, stale: true };
					throw err;
				})
				.finally(() => {
					flight = null;
				});
		}
		return flight;
	};
}

async function getJson(url, ms = 8000) {
	const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(ms) });
	if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
	return res.json();
}

// Aircraft: adsb.fi's open data first, adsb.lol as the spare. Both speak the readsb format.
const FEEDS = [
	{ name: 'adsb.fi', url: `https://opendata.adsb.fi/api/v3/lat/${AIRPORT.lat}/lon/${AIRPORT.lon}/dist/${RADIUS_NM}` },
	{ name: 'adsb.lol', url: `https://api.adsb.lol/v2/point/${AIRPORT.lat}/${AIRPORT.lon}/${RADIUS_NM}` },
];
const KEEP = ['hex', 'flight', 'r', 't', 'desc', 'lat', 'lon', 'alt_baro', 'alt_geom', 'gs', 'track', 'true_heading', 'baro_rate', 'geom_rate', 'category', 'squawk', 'seen', 'seen_pos', 'nav_altitude_mcp', 'ownOp'];

const aircraft = cached(4000, async () => {
	let lastError;
	for (const feed of FEEDS) {
		try {
			const data = await getJson(feed.url);
			const list = (data.ac || data.aircraft || [])
				.filter((a) => typeof a.lat === 'number' && typeof a.lon === 'number')
				.map((a) => Object.fromEntries(KEEP.filter((k) => a[k] !== undefined).map((k) => [k, typeof a[k] === 'string' ? a[k].trim() : a[k]])));
			return { source: feed.name, now: data.now || Date.now(), ac: list };
		} catch (err) {
			lastError = err;
		}
	}
	throw lastError;
});

// Weather: the latest METAR and TAF for WIII from aviationweather.gov.
const weather = cached(5 * 60 * 1000, async () => {
	const [metar, taf] = await Promise.allSettled([
		getJson('https://aviationweather.gov/api/data/metar?ids=WIII&format=json&hours=2'),
		getJson('https://aviationweather.gov/api/data/taf?ids=WIII&format=json'),
	]);
	if (metar.status !== 'fulfilled' || !metar.value?.length) throw new Error('no METAR');
	const m = metar.value[0];
	return {
		source: 'aviationweather.gov',
		raw: m.rawOb,
		obsTime: m.obsTime,
		temp: m.temp,
		dewp: m.dewp,
		wdir: m.wdir,
		wspd: m.wspd,
		wgst: m.wgst ?? null,
		visib: m.visib,
		altim: m.altim,
		wx: m.wxString || '',
		clouds: (m.clouds || []).map((c) => ({ cover: c.cover, base: c.base })),
		taf: taf.status === 'fulfilled' && taf.value?.length ? taf.value[0].rawTAF : null,
	};
});

function send(req, res, status, type, body, cache = 'no-store') {
	let buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
	const headers = { 'content-type': type, 'cache-control': cache, 'x-content-type-options': 'nosniff' };
	if (buf.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && /^(text|application\/(json|manifest))|svg/.test(type)) {
		buf = gzipSync(buf);
		headers['content-encoding'] = 'gzip';
		headers.vary = 'accept-encoding';
	}
	headers['content-length'] = buf.length;
	res.writeHead(status, headers);
	res.end(req.method === 'HEAD' ? undefined : buf);
}

const fileCache = new Map();

async function serveStatic(req, res, path) {
	let rel = normalize(decodeURIComponent(path)).replace(/^([/\\])+/, '');
	if (rel === '' || rel.endsWith('/')) rel += 'index.html';
	const file = join(ROOT, rel);
	if (!file.startsWith(ROOT)) return send(req, res, 403, 'text/plain', 'Forbidden');
	try {
		const info = await stat(file);
		if (!info.isFile()) throw new Error('not a file');
		let entry = fileCache.get(file);
		if (!entry || entry.mtime !== info.mtimeMs) {
			entry = { mtime: info.mtimeMs, body: await readFile(file) };
			fileCache.set(file, entry);
		}
		const type = TYPES[extname(file)] || 'application/octet-stream';
		send(req, res, 200, type, entry.body, rel.startsWith('data/') ? 'public, max-age=3600' : 'no-cache');
	} catch {
		send(req, res, 404, 'text/plain; charset=utf-8', 'Not found');
	}
}

createServer(async (req, res) => {
	const { pathname } = new URL(req.url, 'http://localhost');
	if (req.method !== 'GET' && req.method !== 'HEAD') return send(req, res, 405, 'text/plain', 'Method not allowed');
	try {
		if (pathname === '/api/aircraft') return send(req, res, 200, TYPES['.json'], JSON.stringify(await aircraft()));
		if (pathname === '/api/weather') return send(req, res, 200, TYPES['.json'], JSON.stringify(await weather()), 'public, max-age=120');
		if (pathname.startsWith('/api/')) return send(req, res, 404, TYPES['.json'], '{"error":"unknown endpoint"}');
		return serveStatic(req, res, pathname);
	} catch (err) {
		send(req, res, 502, TYPES['.json'], JSON.stringify({ error: String(err.message || err) }));
	}
}).listen(PORT, () => console.log(`Tiny CGK on http://localhost:${PORT}`));
