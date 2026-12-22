# Event maps

A map starts from events with a recorded place. A pin also needs coordinates. You can inspect all matching events with `map_data` or `map --data` before drawing anything. The renderer uses the packaged atlas, works offline and needs no browser for SVG or PDF.

## Recreate the Spanish monarchy map

In the viewer, set the map area and period, then choose **Save as → PNG (350 dpi)** for a 4,375 × 2,975 pixel image.

Choose the 18th century and turn detailed geography off. The bundled example has 63 events at 32 points in this period.

![Spanish monarchy events from 1701 through 1800](../screenshots/spanish-monarchy-map.svg)

```sh
genealib map examples/royals/spain.ged --century 18 --no-detailed \
  --title "Spanish monarchy" --data local/spain.json -o local/spain.svg
```

```python
import genealib

source = "examples/royals/spain.ged"
filters = dict(century=18, detailed=False)
data = genealib.map_data(source, **filters)
assert (len(data["events"]), len(data["pins"])) == (63, 32)
for extension in ("svg", "pdf"):
    genealib.export_map(source, f"local/spain.{extension}", **filters,
                         title="Spanish monarchy")
```

The default background includes regional boundaries, rivers and town labels. Labels use the selected language when available. Borders reflect modern geography. The background cannot supply a coordinate for an event.

## Set the geographic area with two corners

Use **south, west, north, east**. Each pair is latitude then longitude, in signed decimal degrees. West and south are negative. These examples use a box around the Iberian Peninsula.

```sh
genealib map examples/royals/spain.ged --century 18 --bounds 35 -10 44 5 \
  --data local/area.json -o local/area.pdf
```

```python
import genealib

source = "examples/royals/spain.ged"
area = ((35, -10), (44, 5))
report = genealib.map_data(source, century=18, bounds=area)
assert len(report["events"]) == 38
assert len(report["pins"]) == 16
genealib.export_map(source, "local/area.svg", century=18, bounds=area)
```

The Python API also accepts copied text such as `"35 -10 44 5"`. Keep latitudes in the range −90 to 90 and longitudes in −180 to 180. South must be below north and west must be below east. Split a region crossing the antimeridian into two exports.

Bounds **filter the events** as well as frame the drawing. Points on the boundary count. Unlocated events cannot pass a bounds filter. With no bounds the renderer fits the pins. To compare decades at the same scale, pass identical bounds to every call.

## Combine dates, people and places

- **Time.** `century=18` covers 1701 through 1800. `decade=1780` covers 1780 through 1789. Choose one. A bounded range can overlap several periods. `century="unknown"` includes missing or unusable dates and open limits such as `BEF 1800`.
- **People.** Use the same [branch or comparison](relationships.md) as a tree, then optionally narrow the group with `person`. Repeat `--person` in the CLI. A shared event can match through one selected participant.
- **Generation.** `generations` controls branch depth. The singular `generation` filters events by distance from a separate `reference`. Use `-1` for parents, `0` for the reference, `1` for children and `"other"` for people without an assigned distance. The reference alone adds distances to the report.
- **Text.** `search` checks participants, places and event types. `place` accepts an exact displayed place in the selected language. Use `place="?"` for events with a place but no point.
- **Event.** Use a GEDCOM tag, for example `BIRT`, `DEAT`, `MARR`, `RESI` or `IMMI`. An unsupported tag raises an error. A valid tag can return no events.

```sh
genealib map examples/royals/spain.ged --reference "Felipe VI of Spain" \
  --generation -1 --event BIRT --language es --data local/parents.json
genealib map examples/royals/spain.ged --decade 1780 --search Madrid \
  --data local/madrid.json
genealib map examples/demo.ged --person "Leo Bellmere" --person "Ruth Mercer" \
  -o local/cousins.html
```

```python
import genealib

births = genealib.map_data("examples/royals/spain.ged", event="BIRT",
                           reference="Felipe VI of Spain", generation=-1,
                           language="es")
print([event["place"] for event in births["events"]])
```

For analysis over time, use the [births notebook](../tutorials/births.ipynb). The [report reference](../reports.md#map-report) explains the difference between candidate people, matching events, decades and pins.

### Supported event tags

| Category | Tags |
| --- | --- |
| Life and family | `NAME`, `BIRT`, `ADOP`, `ENGA`, `MARR`, `MARC`, `MARB`, `MARL`, `MARS`, `ANUL`, `DIV`, `DIVF`, `DEAT`, `BURI`, `CREM` |
| Residence and civic life | `RESI`, `IMMI`, `EMIG`, `CENS`, `NATU`, `NATI` |
| Work, education and estate | `OCCU`, `EDUC`, `GRAD`, `RETI`, `PROB`, `WILL` |
| Religion and ceremonies | `RELI`, `BAPM`, `CHR`, `CHRA`, `CONF`, `BARM`, `BASM`, `BLES`, `FCOM`, `ORDN` |
| Other events and facts | `EVEN`, `FACT` |

## Locate events with missing coordinates

### 1. Export the missing places

```sh
genealib map examples/royals/spain.ged --place '?' \
  --data local/unlocated.json --export-missing local/places.json
genealib map --prompt json
```

`local/unlocated.json` contains event details. `local/places.json` contains only the original place labels with `latitude` and `longitude` set to `null`. Check the labels for private information. Use `--exclude-place` repeatedly or pass `exclude` to `map_data` to remove exact labels from the template. Exclusion leaves the underlying events unchanged.

`--prompt json` prints instructions for working with that template. `--prompt gedcom` prints instructions for editing a separate GEDCOM copy. In Python use `map_coordinate_prompt(language="en", gedcom=False)`. Generating the text does not send either file anywhere.

### 2. Review and reapply a location

Keep the original `PLAC` spelling. Use numbers for verified coordinates and leave both values null when uncertain. This self-contained example makes a temporary file for an imaginary location. It demonstrates the values a completed JSON array would contain.

```python
from pathlib import Path
from tempfile import TemporaryDirectory
import genealib

with TemporaryDirectory() as folder:
    source = Path(folder) / "sample.ged"
    source.write_text("0 HEAD\n0 @A@ INDI\n1 NAME Ada /Test/\n"
                      "1 BIRT\n2 PLAC Sample Town\n0 TRLR\n", encoding="utf-8")
    template = genealib.map_data(source)["missing"]
    assert template == [{"place": "Sample Town", "latitude": None, "longitude": None}]
    rows = [{"place": "Sample Town", "latitude": 50.4, "longitude": -3.57}]
    result = genealib.map_data(source, coordinates=rows)
    assert result["events"][0]["imported"]
    assert result["skipped"] == 0 and not result["missing"]
    genealib.export_map(source, "local/located.svg", coordinates=rows)
```

For a reviewed UTF-8 JSON file saved as `local/reviewed.json`, run the following command with the original GEDCOM.

```text
genealib map examples/royals/spain.ged --coordinates local/reviewed.json --data local/check.json -o local/reviewed.svg
```

### 3. Check what changed

The overlay fills missing points for **every exact occurrence** of an original label, even outside the current filters. Existing GEDCOM coordinates take priority. Unknown places, invalid numbers and duplicate rows increase `skipped`. Conflicting valid pairs for one label cancel that match. Check `missing` and each event's `imported` flag before accepting the map. Supply the reviewed rows again on later calls. Genealib leaves the GEDCOM untouched.

## Choose the final format

SVG and PDF require at least one pin. Interactive HTML requires at least one matching event. The HTML opens with the requested filters and embeds the **full family data**. For a limited handoff, review the [sharing guide](sharing.md) and the rendered output.
