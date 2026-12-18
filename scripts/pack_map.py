"""Refresh Genealib's offline atlas from local ZIPs. See vendor/map.LICENSE.

The normal viewer build only embeds the three finished gzip files. This
maintainer tool uses the standard library and does not contact any service.
"""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import struct
import zipfile

VENDOR = Path(__file__).resolve().parent / "vendor"
# The order and formats below are shared with map_atlas.js.
LANGUAGES = ("es", "ru", "ca", "el")
LAYERS = ("land", "lakes", "rivers_lake_centerlines", "admin_1_states_provinces_lines",
          "admin_0_boundary_lines_land")


def source(folder, theme, extension):
    stem = "cities500" if theme == "cities500" else "ne_10m_" + theme
    path = folder / (stem + ".zip")
    with zipfile.ZipFile(path) as archive:
        return archive.read(stem + "." + extension)


def attributes(folder, theme):
    """Read UTF-8 DBF fields from the Natural Earth shapefile."""
    data = source(folder, theme, "dbf")
    count, start, width = struct.unpack_from("<IHH", data, 4)
    fields = [(data[i:i+11].split(b"\0")[0].decode().upper(), data[i+16])
              for i in range(32, start-1, 32)]
    for row in range(count):
        pos = start + row*width + 1
        record = {}
        for key, length in fields:
            record[key] = data[pos:pos+length].strip(b" \0").decode("utf-8")
            pos += length
        yield record


def paths(folder, theme):
    """Yield each polyline or polygon ring separately, including holes."""
    data = source(folder, theme, "shp")
    start = 100
    while start < len(data):
        words, = struct.unpack_from(">I", data, start+4)
        kind, = struct.unpack_from("<I", data, start+8)
        if kind in (3, 5):
            parts, count = struct.unpack_from("<II", data, start+44)
            offsets = struct.unpack_from(f"<{parts}I", data, start+52) + (count,)
            coords = start + 52 + parts*4
            for first, last in zip(offsets, offsets[1:]):
                yield struct.iter_unpack("<dd", data[coords+16*first:coords+16*last])
        elif kind != 0:
            raise ValueError(f"Unexpected shape type {kind} in {theme}")
        start += 8 + words*2


def unsigned(buf, n):
    while n >= 128:
        buf.append(128 | (n & 127))
        n >>= 7
    buf.append(n)


def delta(buf, n):
    unsigned(buf, n*2 if n >= 0 else -n*2-1)


def geography(folder):
    # All vertices at millidegree precision. Reset the delta at each new path.
    result = bytearray()
    for theme in LAYERS:
        body = bytearray()
        count = total = 0
        for ring in paths(folder, theme):
            points = [(round(x*1000), round(y*1000)) for x, y in ring]
            unsigned(body, len(points))
            x = y = 0
            for a, b in points:
                delta(body, a-x)
                delta(body, b-y)
                x, y = a, b
            count += 1
            total += len(points)
        unsigned(result, count)
        unsigned(result, total)
        result.extend(body)
    return result


def label(row, name):
    variants = (row.get("NAME_" + lang.upper(), "") for lang in LANGUAGES)
    return [name, *(other if other != name else "" for other in variants)]


def areas(folder, country):
    theme = "admin_0_countries" if country else "admin_1_states_provinces"
    result = []
    for row in attributes(folder, theme):
        x, y = ("LABEL_X", "LABEL_Y") if country else ("LONGITUDE", "LATITUDE")
        name = row["NAME_EN"] or row["NAME"]
        if not name or not row[x] or not row[y]:
            continue
        # Keep the Spanish province labels consistent with the city names.
        if not country and row["ISO_3166_2"] in ("ES-L", "ES-GI"):
            row["NAME_ES"] = name
        rank = float(row["MIN_LABEL"]) if country else int(row["SCALERANK"])
        # The extended ISO field sometimes points at the administering country
        # (e.g. France for Clipperton Island). Keep the actual territory name.
        code = row["ISO_A2"] if country else ""
        if country and row["ADM0_A3"] == row["ISO_A3_EH"]:
            code = row["ISO_A2_EH"]
        result.append([round(float(row[x]), 3), round(float(row[y]), 3), rank,
                       code if len(code) == 2 else "", *label(row, name)])
    return sorted(result, key=lambda r: r[2])


def local_names(folder, codes):
    """Supplement Natural Earth with modern GeoNames spellings where available."""
    spellings = {}
    for cc in ("AD", "BY", "CY", "DE", "ES", "FR", "GB", "GR", "IT", "PT", "RU"):
        with zipfile.ZipFile(folder / "alternatenames" / (cc + ".zip")) as archive:
            for line in archive.open(cc + ".txt"):
                fields = line.decode("utf-8").rstrip("\r\n").split("\t")
                _, code, lang, text, preferred, short, slang, historic, _, end = fields
                if code not in codes or lang not in LANGUAGES or not text:
                    continue
                if (short and not preferred) or slang or historic or end:
                    continue
                choices = spellings.setdefault((code, lang), [set(), set()])
                choices[bool(preferred)].add(text)
    for (code, lang), (names, preferred) in spellings.items():
        # Ignore ambiguous alternatives unless the source flags a preferred one.
        candidates = preferred or names
        if len(candidates) == 1:
            yield code, LANGUAGES.index(lang), next(iter(candidates))


def settlements(folder):
    # Population buckets and longitude bands allow seeking to the viewport.
    labels = {}
    names = {row["GEONAMESID"]: row for row in attributes(folder, "populated_places")}
    groups = {}
    for line in source(folder, "cities500", "txt").splitlines():
        fields = line.decode("utf-8").split("\t")
        code, name = fields[:2]
        y, x = map(float, fields[4:6])
        rank = int(fields[14]).bit_length()
        if fields[7] == "PPLC":
            rank = max(rank, 21)
        elif fields[7] == "PPLX":
            rank = min(rank, 13)  # show urban neighbourhoods at closer zoom
        # Check both proximity and country because some upstream IDs are stale.
        row = names.get(code)
        if (row and row["ISO_A2"] == fields[8] and abs(float(row["LONGITUDE"])-x) < .2
                and abs(float(row["LATITUDE"])-y) < .2):
            labels[code] = label(row, name)[1:]
        else:
            labels[code] = [""] * len(LANGUAGES)
        groups.setdefault(rank, []).append((round(x*1000), round(y*1000), name, code))
    for code, column, text in local_names(folder, labels):
        if not labels[code][column]:
            labels[code][column] = text

    result = bytearray()
    variants = {}
    index = 0
    for rank in sorted(groups, reverse=True):
        rows = sorted(groups[rank], key=lambda r: (r[0]//2000, r[1]//2000, r[0], r[1]))
        # Small spatial cells also keep neighbouring coordinate deltas short.
        unsigned(result, rank)
        unsigned(result, len(rows))
        x = y = 0
        for a, b, name, code in rows:
            delta(result, a-x)
            delta(result, b-y)
            result.extend(name.encode("utf-8"))
            result.append(0)
            x, y = a, b
            translations = [s if s != name else "" for s in labels[code]]
            if any(translations):
                variants[index] = translations
            index += 1
    print(f"{index:,} settlement labels")
    return result, variants


def save(name, data):
    packed = gzip.compress(data, compresslevel=9, mtime=0)
    path = VENDOR / ("map-" + name + ".gz")
    path.write_bytes(packed)
    print(path.name, len(packed), hashlib.sha256(packed).hexdigest())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Folder of original ZIP files listed in vendor/map.LICENSE")
    folder = parser.parse_args().directory
    lines = geography(folder)
    towns, variants = settlements(folder)
    names = {"countries": areas(folder, True), "regions": areas(folder, False), "variants": variants}
    save("shapes", lines)
    save("names", json.dumps(names, ensure_ascii=False, separators=(",", ":")).encode())
    save("towns", towns)


if __name__ == "__main__":
    main()
