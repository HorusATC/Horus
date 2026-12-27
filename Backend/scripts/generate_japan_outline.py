#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import shutil
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

import shapefile
from shapely.geometry import MultiPolygon, Polygon, box, shape
from shapely.ops import unary_union
from shapely.validation import make_valid

NATURAL_EARTH_LAND_URL = (
    "https://naciscdn.org/naturalearth/10m/physical/ne_10m_land.zip"
)
CLIP_WEST = 122.0
CLIP_EAST = 154.0
CLIP_SOUTH = 20.0
CLIP_NORTH = 46.0
DEFAULT_TOLERANCE_DEG = 0.007
DEFAULT_MIN_AREA_DEG2 = 0.0008
DEFAULT_COORD_DECIMALS = 3
REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUT = REPO_ROOT / "Backend" / "src" / "main" / "resources" / "fix" / "japan-outline.json"


def download_zip(url: str, dest: Path) -> None:
    with urllib.request.urlopen(url) as response, dest.open("wb") as out:
        shutil.copyfileobj(response, out)


def load_land_geometries(extract_dir: Path) -> list:
    shp_paths = list(extract_dir.rglob("ne_10m_land.shp"))
    if not shp_paths:
        raise FileNotFoundError("ne_10m_land.shp not found in archive")
    reader = shapefile.Reader(str(shp_paths[0]))
    geometries = []
    for sr in reader.iterShapeRecords():
        geom = shape(sr.shape.__geo_interface__)
        if geom.is_empty:
            continue
        geometries.append(make_valid(geom))
    return geometries


def polygon_centroid_lon_lat(poly: Polygon) -> tuple[float, float]:
    c = poly.representative_point()
    return float(c.x), float(c.y)


def is_japanese_landmass(poly: Polygon) -> bool:
    lon, lat = polygon_centroid_lon_lat(poly)
    area = float(poly.area)

    if lon < CLIP_WEST or lon > CLIP_EAST or lat < CLIP_SOUTH or lat > CLIP_NORTH:
        return False

    if lat > 45.55 and lon < 146.2:
        return False
    if lon > 145.5 and lat > 43.55:
        return False
    if lon < 124.0 and lat > 28.0:
        return False
    if lon < 129.1 and lat > 33.4:
        return False
    if lon < 128.35 and lat > 32.8:
        return False
    if lon < 129.0 and 33.4 < lat < 34.0 and area > 0.02:
        return False
    if 37.2 <= lat <= 37.85 and 130.4 <= lon <= 131.2:
        return False
    if lat < 22.5 and lon < 124.0:
        return False
    return True


def iter_polygons(geom) -> list[Polygon]:
    if geom.is_empty:
        return []
    if isinstance(geom, Polygon):
        return [geom]
    if isinstance(geom, MultiPolygon):
        return [p for p in geom.geoms if isinstance(p, Polygon) and not p.is_empty]
    polys = []
    if hasattr(geom, "geoms"):
        for g in geom.geoms:
            polys.extend(iter_polygons(g))
    return polys


def ring_to_lat_lon(
    coords, decimals: int
) -> list[list[float]]:
    ring: list[list[float]] = []
    for x, y, *_ in coords:
        lat = round(float(y), decimals)
        lon = round(float(x), decimals)
        if ring and ring[-1][0] == lat and ring[-1][1] == lon:
            continue
        ring.append([lat, lon])
    if len(ring) >= 2 and ring[0] == ring[-1]:
        ring.pop()
    return ring


def polygon_to_rings(poly: Polygon, decimals: int) -> list[list[list[float]]]:
    rings: list[list[list[float]]] = []
    exterior = ring_to_lat_lon(poly.exterior.coords, decimals)
    if len(exterior) >= 3:
        rings.append(exterior)
    for interior in poly.interiors:
        hole = ring_to_lat_lon(interior.coords, decimals)
        if len(hole) >= 3:
            rings.append(hole)
    return rings


def build_outline(
    geometries: list,
    tolerance_deg: float,
    min_area_deg2: float,
    decimals: int,
) -> list[list[list[float]]]:
    clip = box(CLIP_WEST, CLIP_SOUTH, CLIP_EAST, CLIP_NORTH)
    clipped_parts = []
    for geom in geometries:
        inter = make_valid(geom).intersection(clip)
        if inter.is_empty:
            continue
        clipped_parts.append(inter)
    if not clipped_parts:
        raise RuntimeError("no land intersected Japan clip box")

    merged = make_valid(unary_union(clipped_parts))
    kept: list[Polygon] = []
    for poly in iter_polygons(merged):
        if float(poly.area) < min_area_deg2:
            continue
        if not is_japanese_landmass(poly):
            continue
        simplified = make_valid(poly.simplify(tolerance_deg, preserve_topology=True))
        for part in iter_polygons(simplified):
            if float(part.area) < min_area_deg2 * 0.5:
                continue
            kept.append(part)

    kept.sort(key=lambda p: float(p.area), reverse=True)
    outline: list[list[list[float]]] = []
    for poly in kept:
        outline.extend(polygon_to_rings(poly, decimals))
    return outline


def count_points(outline: list[list[list[float]]]) -> int:
    return sum(len(ring) for ring in outline)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--tolerance", type=float, default=DEFAULT_TOLERANCE_DEG)
    parser.add_argument("--min-area", type=float, default=DEFAULT_MIN_AREA_DEG2)
    parser.add_argument("--decimals", type=int, default=DEFAULT_COORD_DECIMALS)
    parser.add_argument("--source-zip", type=Path, default=None)
    parser.add_argument("--url", default=NATURAL_EARTH_LAND_URL)
    args = parser.parse_args(argv)

    with tempfile.TemporaryDirectory(prefix="ne-japan-outline-") as tmp:
        tmp_dir = Path(tmp)
        zip_path = args.source_zip
        if zip_path is None:
            zip_path = tmp_dir / "ne_10m_land.zip"
            print(f"Downloading {args.url}", file=sys.stderr)
            download_zip(args.url, zip_path)
        extract_dir = tmp_dir / "extract"
        extract_dir.mkdir()
        with zipfile.ZipFile(zip_path) as zf:
            zf.extractall(extract_dir)
        geometries = load_land_geometries(extract_dir)
        outline = build_outline(
            geometries, args.tolerance, args.min_area, args.decimals
        )

    points = count_points(outline)
    payload = json.dumps(outline, separators=(",", ":"), ensure_ascii=True)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(payload + "\n", encoding="utf-8")
    print(
        json.dumps(
            {
                "rings": len(outline),
                "points": points,
                "bytes": len(payload.encode("utf-8")),
                "tolerance_deg": args.tolerance,
                "min_area_deg2": args.min_area,
                "decimals": args.decimals,
                "out": str(args.out),
            },
            indent=2,
        )
    )
    if not (3000 <= points <= 10000):
        print(
            f"warning: point count {points} outside target 3000-10000",
            file=sys.stderr,
        )
    if len(payload.encode("utf-8")) > 300_000:
        print(
            f"warning: JSON size {len(payload.encode('utf-8'))} exceeds ~300KB",
            file=sys.stderr,
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
