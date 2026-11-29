# Tiny CGK

A tiny live model of Jakarta's Soekarno–Hatta airport (CGK / WIII): aircraft come down the approach,
land, taxi to their gates, push back and take off again over an illustrated map of the real airfield,
under the real weather and the real time of day.

It is a tribute to Eliot Hertenstein's [Tiny SFO](https://tinysfo.com), rebuilt from scratch for
Jakarta. No code, artwork or data is shared with it.

```bash
cd tiny-cgk
node server.mjs          # then open http://localhost:8080
```

Node 18 or newer, no dependencies, no build step.

## What is real and what is modelled

| | Source | Notes |
| --- | --- | --- |
| The map | OpenStreetMap | Runways, taxiways, stands, terminals, the Kalayang viaduct and 12,000 buildings, drawn in the browser. |
| Aircraft with a green lamp | [adsb.fi](https://adsb.fi), then [adsb.lol](https://adsb.lol) | Real positions, polled every 5 s through `/api/aircraft`. The Radar tab lists everything heard within 40 NM. |
| Weather | aviationweather.gov METAR for WIII | Cloud, rain, thunder, haze and wind. The wind (or a real aircraft seen landing) picks the runway direction. |
| Day and night | The sun's position over Jakarta | Runway, taxiway, apron and street lighting come on at dusk. |
| Everything else that moves | A model | See below. |

Open ADS-B receivers around Jakarta are few, and they lose aircraft at two or three thousand feet, so
almost nothing is heard on the ground. Rather than show an empty airport, the rest of the traffic is a
model, and the page says so wherever it matters (every aircraft's page is marked *Live*, *Modelled*,
or *Tracked in · modelled*):

- **The timetable** is drawn from a random stream seeded by the date, so everyone sees the same flights
  at the same times. The flights are invented; the airlines, fleets, routes, terminals and the rhythm of
  the day (about three quarters of the real traffic) follow the real airport.
- **Movement** is simulated: a 3° approach, touchdown and roll-out, the first exit that can be made, a
  route over the real taxiway graph to a free stand that fits, a turnaround, pushback, taxi out, and a
  take-off. A tower keeps each runway to one aircraft at a time (arrivals that find it occupied go
  around) and taxiing aircraft give way to each other.
- **Hand-over**: a real arrival that the receivers lose on final is picked up by the model where it was
  last heard, landed on the runway it was lined up with, and taxied to a stand under its real callsign.
- **Trains**: the Kalayang skytrain and the airport train run to a timetable, not to live positions.
- **Scenery**: cars, taxis, buses and motorbikes on the main roads, and kites over the kampungs on a dry
  afternoon.

Open the page as static files (no server) and the live feeds are simply absent: the model still runs,
with typical weather.

## Layout

```
server.mjs              static files + /api/aircraft and /api/weather (cached proxies; the feeds send no CORS headers)
scripts/build_map.py    OpenStreetMap → public/data/map.json (standard library only)
public/
  index.html, style.css
  data/map.json         the map layers and the taxi graph, in metres, runways along +x
  js/main.js            start-up and the frame loop
  js/basemap.js         the illustrated map, painted into tiles; the night-lighting tiles
  js/view.js            camera, pointer, tile cache
  js/graph.js           taxi graph, router (no sharp turns), smoothed paths
  js/timetable.js       the seeded daily timetable
  js/sim.js             the traffic model and its tower
  js/live.js            the ADS-B feed: smoothing, final-approach detection
  js/aircraft.js        aircraft sprites, liveries, lights
  js/data.js            airlines, liveries, fleets, routes
  js/sky.js             sun, cloud bank, cloud shadows, rain, haze
  js/trains.js          Kalayang and the airport train
  js/traffic.js         road traffic (keeping left) and kites: scenery
  js/scene.js, js/ui.js what is drawn each frame; the panel
test/                   headless checks of the model (node test/sim-stats.mjs, node test/handover.mjs)
```

## Rebuilding the map

```bash
python3 scripts/build_map.py     # downloads ~100 MB of OSM XML into .osm-cache/ on first run
```

The map frame is the airport reference point at the origin, metres, turned 21.7° so that runways 07/25
lie along +x. `meta.rot` in the JSON records the turn; `live.js` applies the same projection to ADS-B
positions.

## URL switches

`?t=2026-11-30T03:00:00Z` shows another moment · `?rate=10` runs the model's clock faster ·
`?wx=clear|cloudy|rain|storm|haze` and `?sun=-20` (elevation in degrees) override the sky ·
`?x=&y=&s=` set the camera.

## Deploying

Anything that can run `node server.mjs` works (it honours `PORT`). The two API routes are thin cached
proxies: one upstream request per 4 s for aircraft and per 5 min for weather, however many visitors
there are. Please keep it that way; adsb.fi and adsb.lol are community services with rate limits.

## Credits

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL.
  `public/data/map.json` is derived from it and carries the same licence.
- Aircraft positions: [adsb.fi](https://adsb.fi) open data and [adsb.lol](https://adsb.lol).
- Weather: NOAA Aviation Weather Center.
- The idea: [Tiny SFO](https://tinysfo.com) by Eliot Hertenstein.

Not for navigation. Not affiliated with the airport, its operator or any airline; airline names and
colours are used only to identify whose aircraft is whose.
