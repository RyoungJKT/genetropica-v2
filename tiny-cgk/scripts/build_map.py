#!/usr/bin/env python3
"""Build public/data/map.json for Tiny CGK from OpenStreetMap.

Downloads the airport area from the OSM API (cached as .osm tiles in --osm-dir), projects it to a
local frame in metres, turns it so the runways lie along +x, and writes one compact JSON file with
the drawable layers and the taxi graph the traffic model drives on.

Standard library only:  python3 scripts/build_map.py [--osm-dir .osm-cache]

Map data (c) OpenStreetMap contributors, ODbL.
"""
import argparse
import collections
import glob
import json
import math
import os
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

# Airport reference point (WIII ARP) and the area fetched around it.
LAT0, LON0 = -6.1256, 106.6558
SOUTH, NORTH, WEST, EAST = -6.152, -6.083, 106.612, 106.702
# True bearing of the runways (07/25). The map frame is turned by TILT less than that, so the
# runways run left to right with a slight climb, the way the airport sits in its own diagrams.
RUNWAY_BEARING = 68.3
TILT = 0.0
ROT = math.radians(90.0 - RUNWAY_BEARING - TILT)  # counter-clockwise angle from east to +u
# Everything further than this ellipse (map frame, metres) is hidden under the cloud ring.
CLIP_C = (110.0, 180.0)
CLIP_R = (3650.0, 2850.0)
BUILDING_R = (3750.0, 2950.0)


# ---------------------------------------------------------------- download

def fetch_tile(osm_dir, w, s, e, n, depth=0):
    name = os.path.join(osm_dir, f"t_{w:.4f}_{s:.4f}_{e:.4f}_{n:.4f}.osm")
    if os.path.exists(name) and os.path.getsize(name) > 200:
        return
    url = f"https://api.openstreetmap.org/api/0.6/map?bbox={w:.5f},{s:.5f},{e:.5f},{n:.5f}"
    for attempt in range(4):
        r = subprocess.run(
            ["curl", "-sS", "-m", "120", "-A", "tiny-cgk-map-builder/0.1", "-o", name + ".part", "-w", "%{http_code}", url],
            capture_output=True, text=True)
        code = r.stdout.strip()
        if code == "200":
            os.rename(name + ".part", name)
            print("  fetched", os.path.basename(name), os.path.getsize(name), flush=True)
            time.sleep(1.5)
            return
        # The API answers 400 when a box holds more than 50,000 nodes: quarter it.
        if code == "400" and depth < 4:
            mx, my = (w + e) / 2, (s + n) / 2
            for box in ((w, s, mx, my), (mx, s, e, my), (w, my, mx, n), (mx, my, e, n)):
                fetch_tile(osm_dir, *box, depth + 1)
            return
        time.sleep(4 * (attempt + 1))
    sys.exit(f"could not fetch {url}")


def download(osm_dir):
    os.makedirs(osm_dir, exist_ok=True)
    if glob.glob(os.path.join(osm_dir, "*.osm")):
        return
    print("downloading OSM data...", flush=True)
    nx, ny = 4, 3
    for i in range(nx):
        for j in range(ny):
            fetch_tile(osm_dir,
                       WEST + (EAST - WEST) * i / nx, SOUTH + (NORTH - SOUTH) * j / ny,
                       WEST + (EAST - WEST) * (i + 1) / nx, SOUTH + (NORTH - SOUTH) * (j + 1) / ny)


def load(osm_dir):
    nodes, ways, rels = {}, {}, {}
    for f in sorted(glob.glob(os.path.join(osm_dir, "*.osm"))):
        for _, el in ET.iterparse(f, events=("end",)):
            if el.tag == "node":
                i = int(el.get("id"))
                if i not in nodes:
                    tags = {t.get("k"): t.get("v") for t in el.findall("tag")}
                    nodes[i] = (float(el.get("lat")), float(el.get("lon")), tags)
                el.clear()
            elif el.tag == "way":
                i = int(el.get("id"))
                if i not in ways:
                    ways[i] = ([int(n.get("ref")) for n in el.findall("nd")],
                               {t.get("k"): t.get("v") for t in el.findall("tag")})
                el.clear()
            elif el.tag == "relation":
                i = int(el.get("id"))
                if i not in rels:
                    rels[i] = ([(m.get("type"), int(m.get("ref")), m.get("role")) for m in el.findall("member")],
                               {t.get("k"): t.get("v") for t in el.findall("tag")})
                el.clear()
    return nodes, ways, rels


# ---------------------------------------------------------------- geometry

COS0 = math.cos(math.radians(LAT0))
CR, SR = math.cos(ROT), math.sin(ROT)


def project(lat, lon):
    e = (lon - LON0) * COS0 * 111320.0
    n = (lat - LAT0) * 110574.0
    return (e * CR + n * SR, -e * SR + n * CR)


def in_clip(p, r=None):
    # Features are kept a little beyond the island, so the rim of cloud has something under it.
    r = r or (CLIP_R[0] * 1.12, CLIP_R[1] * 1.12)
    return ((p[0] - CLIP_C[0]) / r[0]) ** 2 + ((p[1] - CLIP_C[1]) / r[1]) ** 2 <= 1.0


def any_in_clip(pts, r=None):
    return any(in_clip(p, r) for p in pts)


def simplify(pts, tol):
    """Douglas-Peucker."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a]
        bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        d2 = dx * dx + dy * dy
        worst, wi = 0.0, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            if d2 == 0:
                d = math.hypot(px - ax, py - ay)
            else:
                t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / d2))
                d = math.hypot(px - ax - t * dx, py - ay - t * dy)
            if d > worst:
                worst, wi = d, i
        if worst > tol:
            keep[wi] = True
            stack.append((a, wi))
            stack.append((wi, b))
    return [p for p, k in zip(pts, keep) if k]


def flat(pts):
    """Coordinates as integers in decimetres, flattened."""
    out = []
    for x, y in pts:
        out.append(round(x * 10))
        out.append(round(y * 10))
    return out


def ring_area(pts):
    a = 0.0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        a += x1 * y2 - x2 * y1
    return a / 2


def centroid(pts):
    return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))


def point_in_ring(p, ring):
    x, y = p
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def path_length(pts):
    return sum(math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1))


# ---------------------------------------------------------------- build

def build(nodes, ways, rels):
    def way_pts(nds):
        return [project(nodes[n][0], nodes[n][1]) for n in nds if n in nodes]

    def assemble(member_ways):
        """Join relation member ways into closed rings."""
        segs = [list(ways[w][0]) for w in member_ways if w in ways]
        rings = []
        while segs:
            cur = segs.pop()
            while cur[0] != cur[-1]:
                for k, s in enumerate(segs):
                    if s[0] == cur[-1]:
                        cur += s[1:]
                    elif s[-1] == cur[-1]:
                        cur += s[-2::-1]
                    elif s[-1] == cur[0]:
                        cur = s[:-1] + cur
                    elif s[0] == cur[0]:
                        cur = s[:0:-1] + cur
                    else:
                        continue
                    segs.pop(k)
                    break
                else:
                    break
            if cur[0] == cur[-1] and len(cur) >= 4:
                rings.append(way_pts(cur))
        return rings

    # Every tagged area, as (tags, outer ring, [holes]), from closed ways and multipolygons.
    areas = []
    in_relation = set()
    for members, t in rels.values():
        if t.get("type") != "multipolygon":
            continue
        outers = assemble([ref for typ, ref, role in members if typ == "way" and role != "inner"])
        inners = assemble([ref for typ, ref, role in members if typ == "way" and role == "inner"])
        tags = dict(t)
        if len([k for k in tags if k != "type"]) == 0:
            # Old-style multipolygon: the tags sit on the outer way.
            for typ, ref, role in members:
                if typ == "way" and role != "inner" and ref in ways:
                    tags.update(ways[ref][1])
        for typ, ref, role in members:
            if typ == "way" and role != "inner":
                in_relation.add(ref)
        for o in outers:
            holes = [h for h in inners if point_in_ring(h[0], o)]
            areas.append((tags, o, holes))
    for wid, (nds, t) in ways.items():
        if len(nds) >= 4 and nds[0] == nds[-1] and t:
            if wid in in_relation and not any(k in t for k in ("building", "aeroway", "landuse", "natural", "leisure")):
                continue
            areas.append((t, way_pts(nds), []))

    out = {
        "meta": {
            "lat0": LAT0, "lon0": LON0, "rot": round(math.degrees(ROT), 3),
            "runwayBearing": RUNWAY_BEARING, "clip": [*CLIP_C, *CLIP_R],
            "source": "OpenStreetMap contributors, ODbL", "built": time.strftime("%Y-%m-%d"),
        }
    }

    # ---- flat areas
    area_rules = [
        ("aerodrome", lambda t: t.get("aeroway") == "aerodrome"),
        ("apron", lambda t: t.get("aeroway") == "apron"),
        ("helipad", lambda t: t.get("aeroway") == "helipad"),
        ("water", lambda t: t.get("natural") == "water" or t.get("landuse") in ("reservoir", "basin", "aquaculture")
            or t.get("leisure") == "swimming_pool"),
        ("wood", lambda t: t.get("natural") in ("wood", "scrub") or t.get("landuse") == "forest"),
        ("grass", lambda t: t.get("landuse") in ("grass", "meadow", "recreation_ground", "village_green")
            or t.get("natural") == "grassland" or t.get("leisure") in ("park", "garden", "golf_course")),
        ("farm", lambda t: t.get("landuse") in ("farmland", "orchard", "plant_nursery")),
        ("pitch", lambda t: t.get("leisure") == "pitch"),
        ("cemetery", lambda t: t.get("landuse") == "cemetery"),
        ("residential", lambda t: t.get("landuse") == "residential"),
        ("industrial", lambda t: t.get("landuse") in ("industrial", "commercial", "retail") or t.get("man_made") == "works"),
        ("bare", lambda t: t.get("landuse") in ("construction", "brownfield", "landfill")),
        ("parking", lambda t: t.get("amenity") in ("parking", "motorcycle_parking") and "building" not in t),
        ("platform", lambda t: t.get("railway") == "platform" or t.get("public_transport") == "platform"),
    ]
    layers = collections.defaultdict(list)
    apron_rings = []
    aerodrome_rings = []
    for t, outer, holes in areas:
        if "building" in t and t.get("aeroway") != "aerodrome":
            continue
        for name, rule in area_rules:
            if rule(t):
                if not any_in_clip(outer):
                    break
                tol = 0.4 if name in ("apron", "helipad", "platform") else 1.2
                o = simplify(outer, tol)
                if len(o) < 4 or abs(ring_area(o)) < 15:
                    break
                rings = [flat(o)] + [flat(simplify(h, tol)) for h in holes if len(h) >= 4]
                layers[name].append(rings if len(rings) > 1 else rings[0])
                if name == "apron":
                    apron_rings.append(outer)
                if name == "aerodrome":
                    aerodrome_rings.append(outer)
                break
    out["areas"] = dict(layers)

    def on_airfield(p):
        return any(point_in_ring(p, r) for r in aerodrome_rings)

    def on_apron(p):
        return any(point_in_ring(p, r) for r in apron_rings)

    # ---- buildings
    buildings = []
    hangars = []
    terminals = []
    for t, outer, holes in areas:
        b = t.get("building")
        if not b and t.get("aeroway") not in ("terminal", "hangar") and t.get("man_made") not in ("gasometer", "storage_tank", "water_tower", "tower"):
            continue
        c = centroid(outer)
        if not in_clip(c, BUILDING_R):
            continue
        area = abs(ring_area(outer))
        if area < 9:
            continue
        name = t.get("name", "")
        if t.get("aeroway") == "terminal":
            kind = "terminal"
        elif t.get("aeroway") == "hangar" or b == "hangar":
            kind = "hangar"
        elif b == "roof":
            kind = "roof"
        elif b in ("warehouse", "industrial", "power_substation") or t.get("man_made") == "works":
            kind = "shed"
        elif b in ("gasometer", "storage_tank") or t.get("man_made") in ("gasometer", "storage_tank", "water_tower"):
            kind = "tank"
        elif b in ("mosque",) or t.get("amenity") == "place_of_worship":
            kind = "mosque"
        elif b in ("apartments", "hotel", "office", "commercial", "retail", "hospital", "school", "train_station", "parking", "transportation"):
            kind = "block"
        elif t.get("man_made") == "tower":
            kind = "tower"
        else:
            kind = "house"
        try:
            h = float(str(t.get("height", "")).replace("m", "").strip())
        except ValueError:
            h = 0.0
        if not h:
            try:
                h = float(t.get("building:levels", "")) * 3.4 + 1.5
            except ValueError:
                h = 0.0
        if not h:
            if kind == "terminal":
                h = 24.0 if "3" in name else 15.0
            elif kind == "hangar":
                h = 26.0
            elif kind == "shed":
                h = 9.0 if area > 600 else 6.0
            elif kind == "tank":
                h = 12.0
            elif kind == "roof":
                h = 5.5
            elif kind == "tower":
                h = 60.0
            elif kind == "block":
                h = 16.0 if area > 500 else 10.0
            elif kind == "mosque":
                h = 9.0
            else:
                # Houses: taller as they get bigger; big unnamed roofs on the airfield are sheds.
                if on_airfield(c) and area > 350:
                    kind = "shed"
                    h = 9.0
                elif area > 1500:
                    kind = "shed"
                    h = 9.0
                else:
                    h = 4.2 if area < 90 else 6.0 if area < 260 else 8.0
        o = simplify(outer, 0.35)
        if len(o) < 4:
            continue
        rec = {"k": kind, "h": round(h, 1), "p": flat(o)}
        hs = [flat(simplify(x, 0.35)) for x in holes if len(x) >= 4 and abs(ring_area(x)) > 20]
        if hs:
            rec["i"] = hs
        if name and (kind in ("terminal", "hangar", "tower") or area > 2500):
            rec["n"] = name
        buildings.append(rec)
        if kind == "hangar":
            hangars.append(c)
        if kind == "terminal":
            terminals.append((name, c, area))
    # Draw far to near: sort by the lowest point of the footprint, top of the screen first.
    buildings.sort(key=lambda r: -min(r["p"][1::2]))
    out["buildings"] = buildings

    # ---- lines
    road_class = {
        "motorway": "m", "motorway_link": "m", "trunk": "m", "trunk_link": "m",
        "primary": "p", "primary_link": "p", "secondary": "s", "secondary_link": "s",
        "tertiary": "t", "tertiary_link": "t", "unclassified": "r", "residential": "r",
        "living_street": "l", "service": "v", "pedestrian": "f", "footway": "f", "path": "f", "track": "f",
    }
    roads, rails, waterways, taxiways, jetbridges, treerows = [], [], [], [], [], []
    for wid, (nds, t) in ways.items():
        pts = way_pts(nds)
        if len(pts) < 2 or not any_in_clip(pts):
            continue
        hw = t.get("highway")
        if hw in road_class and t.get("area") != "yes" and t.get("tunnel") != "yes":
            k = road_class[hw]
            if k in ("l", "f") and not any_in_clip(pts, BUILDING_R):
                continue
            rec = {"k": k, "p": flat(simplify(pts, 0.8 if k in "mpst" else 1.2))}
            if t.get("bridge") in ("yes", "viaduct"):
                rec["b"] = 1
            # One-way carriageways, for the cars: 1 along the way, -1 against it.
            if t.get("oneway") == "-1":
                rec["o"] = -1
            elif t.get("oneway") == "yes" or t.get("junction") == "roundabout" or (hw.startswith("motorway") and t.get("oneway") != "no"):
                rec["o"] = 1
            if k == "v" and on_airfield(pts[len(pts) // 2]):
                rec["a"] = 1  # airside or landside service road inside the fence
            roads.append(rec)
        rw = t.get("railway")
        if rw in ("rail", "light_rail") and t.get("tunnel") != "yes":
            rec = {"k": "l" if rw == "light_rail" else "r", "p": flat(simplify(pts, 0.3)), "id": wid}
            if t.get("service") in ("yard", "siding"):
                rec["y"] = 1
            if t.get("bridge") == "yes":
                rec["b"] = 1
            rails.append(rec)
        ww = t.get("waterway")
        if ww in ("river", "canal", "stream", "drain", "ditch") and t.get("tunnel") not in ("yes", "culvert"):
            waterways.append({"w": {"river": 16, "canal": 9, "stream": 4, "drain": 3, "ditch": 2}[ww], "p": flat(simplify(pts, 1.0))})
        aw = t.get("aeroway")
        if aw == "taxiway":
            inside = sum(1 for p in pts if on_apron(p)) / len(pts)
            rec = {"p": flat(simplify(pts, 0.25)), "ap": 1 if inside > 0.6 else 0}
            if t.get("ref"):
                rec["r"] = t["ref"]
            if t.get("bridge") == "yes":
                rec["b"] = 1
            taxiways.append(rec)
        elif aw == "jet_bridge":
            jetbridges.append(flat(pts))
        if t.get("natural") == "tree_row":
            treerows.append(pts)
    out["roads"] = roads
    out["rails"] = rails
    out["waterways"] = waterways
    out["taxiways"] = taxiways
    out["jetbridges"] = jetbridges

    # ---- trees
    trees = []
    for la, lo, t in nodes.values():
        if t.get("natural") == "tree":
            p = project(la, lo)
            if in_clip(p, BUILDING_R):
                trees.append(p)
    for pts in treerows:
        total = path_length(pts)
        n = max(2, int(total / 11))
        for k in range(n + 1):
            d = total * k / n
            for i in range(len(pts) - 1):
                seg = math.dist(pts[i], pts[i + 1])
                if d <= seg or i == len(pts) - 2:
                    f = min(1.0, d / seg) if seg else 0
                    p = (pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f)
                    if in_clip(p, BUILDING_R):
                        trees.append(p)
                    break
                d -= seg
    out["trees"] = flat(trees)

    # ---- runways
    runways = []
    for wid, (nds, t) in ways.items():
        if t.get("aeroway") == "runway":
            pts = way_pts(nds)
            a, b = pts[0], pts[-1]
            if a[0] > b[0]:
                nds, pts, a, b = nds[::-1], pts[::-1], b, a
            lo_name, hi_name = t.get("ref", "07/25").split("/")
            runways.append({
                "ref": t.get("ref"), "w": float(t.get("width", 60)), "len": round(path_length(pts)),
                "a": [round(a[0], 1), round(a[1], 1)], "b": [round(b[0], 1), round(b[1], 1)],
                # "lo" is the designator used when landing/departing towards +u (07s and 06).
                "lo": lo_name, "hi": hi_name, "_nds": nds,
            })
    runways.sort(key=lambda r: -r["a"][1])
    stopways = []
    for wid, (nds, t) in ways.items():
        if t.get("aeroway") == "stopway":
            stopways.append(flat(way_pts(nds)))
    out["stopways"] = stopways

    # ---- taxi graph: every node of a runway, taxiway or stand line; edges between neighbours
    gid = {}
    gnodes = []
    gedges = []
    kind_of = {"taxiway": 0, "runway": 1, "parking_position": 2}
    node_kinds = collections.defaultdict(set)

    def gnode(n):
        if n not in gid:
            gid[n] = len(gnodes)
            gnodes.append(project(nodes[n][0], nodes[n][1]))
        return gid[n]

    pp_ways = []
    for wid, (nds, t) in ways.items():
        aw = t.get("aeroway")
        if aw not in kind_of:
            continue
        nds = [n for n in nds if n in nodes]
        k = kind_of[aw]
        if k == 0:
            wp = way_pts(nds)
            if sum(1 for p in wp if on_apron(p)) / len(wp) > 0.6:
                k = 3  # taxilane across an apron
        for a, b in zip(nds, nds[1:]):
            if a != b:
                gedges.append((gnode(a), gnode(b), k))
        for n in nds:
            node_kinds[gnode(n)].add(k)
        if aw == "parking_position" and len(nds) >= 2:
            pp_ways.append((wid, nds, t))
    for r in runways:
        r["nodes"] = [gid[n] for n in r.pop("_nds") if n in gid]
    out["runways"] = runways

    # ---- stands: where the nose stops, and which way it points
    gate_nodes = [(project(la, lo), t.get("ref", "")) for la, lo, t in nodes.values() if t.get("aeroway") == "gate" and t.get("ref")]
    cargo_rings = []
    for t, outer, holes in areas:
        if t.get("aeroway") == "apron" and "cargo" in t.get("name", "").lower():
            cargo_rings.append(outer)

    padj = collections.defaultdict(set)
    for wid, nds, t in pp_ways:
        for a, b in zip(nds, nds[1:]):
            padj[gid[a]].add(gid[b])
            padj[gid[b]].add(gid[a])

    def hops_to_taxiway(start):
        seen = {start}
        frontier = [start]
        hops = 0
        while frontier:
            if any(node_kinds[n] & {0, 1, 3} for n in frontier):
                return hops
            nxt = []
            for n in frontier:
                for m in padj[n]:
                    if m not in seen:
                        seen.add(m)
                        nxt.append(m)
            frontier = nxt
            hops += 1
        return 10 ** 6

    stands = []
    for wid, nds, t in pp_ways:
        ids = [gid[n] for n in nds]
        pts = [gnodes[i] for i in ids]
        length = path_length(pts)
        if length < 25:
            continue
        ha, hb = hops_to_taxiway(ids[0]), hops_to_taxiway(ids[-1])
        through = ha == 0 and hb == 0
        if hb < ha:
            ids, pts = ids[::-1], pts[::-1]
        stop = pts[-1]
        if not in_clip(stop):
            continue
        # Heading from the last stretch of the lead-in line (about a fuselage length of it).
        back, i = 0.0, len(pts) - 1
        while i > 0 and back < 35:
            back += math.dist(pts[i], pts[i - 1])
            i -= 1
        hdg = math.atan2(stop[1] - pts[i][1], stop[0] - pts[i][0])
        gate, gd = "", 1e9
        for gp, ref in gate_nodes:
            d = math.dist(gp, stop)
            if d < gd:
                gate, gd = ref, d
        zone = ""
        if gd < 130:
            head = gate[0]
            if head in "ABC" and len(gate) <= 3 and not gate[0].isdigit():
                zone = "T1"
            elif head in "DEF":
                zone = "T2"
            elif gate[0].isdigit():
                # T3 gates are plain numbers; T1/T2 remote gates ("1A") do not occur near T3.
                zone = "T3"
        if any(point_in_ring(stop, r) for r in cargo_rings):
            zone = "CARGO"
        elif not zone and any(math.dist(stop, h) < 330 for h in hangars):
            zone = "MX"
        stands.append({
            "n": ids[-1], "path": ids, "x": round(stop[0], 1), "y": round(stop[1], 1),
            "hdg": round(hdg, 3), "len": round(length), "ref": t.get("ref", ""),
            "gate": gate if gd < 130 else "", "zone": zone, "thru": 1 if through else 0,
        })
    # Several lead-in lines can end on the same stop bar (L/C/R variants): keep the longest of each.
    stands.sort(key=lambda s: -s["len"])
    uniq = []
    for s in stands:
        if all(math.hypot(s["x"] - u["x"], s["y"] - u["y"]) > 9 for u in uniq):
            uniq.append(s)
    stands = uniq
    # Stands with no gate nearby take the terminal of the nearest stand that has one, if it is close.
    zoned = [s for s in stands if s["zone"] in ("T1", "T2", "T3")]
    for s in stands:
        if not s["zone"]:
            near = min(zoned, key=lambda z: math.hypot(z["x"] - s["x"], z["y"] - s["y"]))
            d = math.hypot(near["x"] - s["x"], near["y"] - s["y"])
            s["zone"] = near["zone"] if d < 420 else "REMOTE"
            s["remote"] = 1
    stands.sort(key=lambda s: (s["zone"], s["x"]))
    out["stands"] = stands

    holds = [gid[i] for i, (la, lo, t) in nodes.items() if t.get("aeroway") == "holding_position" and i in gid]
    out["graph"] = {
        "nodes": flat(gnodes),
        "edges": [v for e in gedges for v in e],
        "holds": holds,
    }

    # ---- labels and stations
    labels = []
    for la, lo, t in nodes.values():
        if t.get("aeroway") == "terminal" and t.get("ref"):
            p = project(la, lo)
            labels.append({"t": "Terminal " + t["ref"], "k": "sub", "x": round(p[0]), "y": round(p[1])})
    seen_terms = {}
    for name, c, area in terminals:
        if name.startswith("Terminal ") and len(name) <= 11:
            if name not in seen_terms or area > seen_terms[name][1]:
                seen_terms[name] = (c, area)
    for t, outer, holes in areas:
        if t.get("aeroway") == "terminal" and t.get("name") in ("Terminal 1", "Terminal 2"):
            seen_terms.setdefault(t["name"], (centroid(outer), abs(ring_area(outer))))
    for name, (c, area) in seen_terms.items():
        labels.append({"t": name, "k": "term", "x": round(c[0]), "y": round(c[1])})
    out["labels"] = labels
    out["gates"] = [{"x": round(p[0], 1), "y": round(p[1], 1), "r": ref} for p, ref in gate_nodes]

    stations = []
    for la, lo, t in nodes.values():
        if t.get("railway") == "station":
            p = project(la, lo)
            stations.append({"n": t.get("name", ""), "k": "l" if t.get("station") == "light_rail" else "r",
                             "x": round(p[0], 1), "y": round(p[1], 1)})
    out["stations"] = stations
    return out


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("--osm-dir", default=os.path.join(here, "..", ".osm-cache"))
    ap.add_argument("--out", default=os.path.join(here, "..", "public", "data", "map.json"))
    args = ap.parse_args()
    download(args.osm_dir)
    print("parsing...", flush=True)
    nodes, ways, rels = load(args.osm_dir)
    print(f"  {len(nodes)} nodes, {len(ways)} ways, {len(rels)} relations", flush=True)
    data = build(nodes, ways, rels)
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w") as f:
        json.dump(data, f, separators=(",", ":"))
    print("wrote", args.out, os.path.getsize(args.out) // 1024, "KB")
    for k, v in data.items():
        if isinstance(v, list):
            print(f"  {k}: {len(v)}")
    for k, v in data["areas"].items():
        print(f"  areas.{k}: {len(v)}")
    zones = collections.Counter(s["zone"] for s in data["stands"])
    print("  stands by zone:", dict(zones))
    print("  runways:", [(r["ref"], r["len"], r["a"], r["b"], len(r["nodes"])) for r in data["runways"]])


if __name__ == "__main__":
    main()
