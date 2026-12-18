# Quickstart

A relative asks for a diagram of John F. Kennedy, his parents and his mother's parents. Start with the [installation](installation.md) and run either version below from the repository root. The first export needs only the Python package.

## From the terminal

```sh
genealib tree examples/kennedy/kennedy.ged --find JFK --data local/candidates.json
```

Open `local/candidates.json` and check `people`. Both John F. Kennedy and John F. Kennedy Jr. match. Pick the full name for this example. For a name shared by several people, use the returned `id` after checking the [record details](user_guide/search.md).

```sh
genealib tree examples/kennedy/kennedy.ged \
  --focus "John F. Kennedy" --scope ancestors --generations 1 \
  --expand "Rose Fitzgerald Kennedy" --selection-only \
  --data local/branch.json -o local/branch.html
```

Open `local/branch.html`. The first generation adds both parents. Expanding Rose adds her parents while leaving Joseph's line at the original depth. You should see **five people**. The accompanying JSON is for checking the result. Keep it separate from the file you plan to send.

## From Python

```python
from pathlib import Path
import genealib

source = Path("examples/kennedy/kennedy.ged")
hits = genealib.tree_data(source, find="JFK")
print([(p["id"], p["name"]) for p in hits["people"]])

branch = dict(focus="John F. Kennedy", scope="ancestors",
              generations=1, expand=["Rose Fitzgerald Kennedy"])
report = genealib.tree_data(source, **branch)
assert len(report["people"]) == 5
print([p["name"] for p in report["people"]])

page = genealib.export_tree(source, "local/branch.html",
                            selection_only=True, **branch)
print(page.resolve())
```

The two versions intentionally choose the same output path. Running both replaces the first export. The GEDCOM stays unchanged. A selection limits which people are embedded, but their notes and media can still mention other people. [Check before sharing](user_guide/sharing.md).

## Compare the two brothers

Change the question to “How is Robert related to John?” The first person is the reference. With partners shown, the diagram includes six people.

```sh
genealib tree examples/kennedy/kennedy.ged \
  --compare "John F. Kennedy" "Robert F. Kennedy" \
  --no-compact --selection-only -o local/brothers.html
```

![The two Kennedy brothers, their parents and their spouses](screenshots/kennedy-family.webp)

## Make your first map

Use a separate output name for a different family. This creates a vector map without launching Chrome.

```sh
genealib map examples/royals/spain.ged -o local/spain.svg \
  --title "Spanish monarchy" --century 18 --no-detailed
```

```python
import genealib

path = genealib.export_map("examples/royals/spain.ged", "local/spain.svg",
                           title="Spanish monarchy", century=18, detailed=False)
assert path.read_bytes().startswith(b"<svg")
```

Next, [crop the map to two corners](user_guide/maps.md), [export a printable family book](user_guide/trees.md) or look up [all options and defaults](options.md).
