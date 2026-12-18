# Names and keyword search

There are three different questions you can ask about a person.

| Question | CLI | Python |
| --- | --- | --- |
| Which records could be the person I mean? | `tree --find` | `tree_data(find=...)` |
| Which records mention a topic or relationship? | `tree --search` | `tree_data(search=...)` |
| Which relatives belong in the drawing? | `--focus` or `--compare` with `--scope` | `focus` or `compare` with `scope` |

## Resolve a name first

```sh
genealib tree examples/kennedy/kennedy.ged --find JFK
```

Search returns both John F. Kennedy and John F. Kennedy Jr. Read the names, dates and other facts before selecting one. With a unique full name you can pass the name directly. With repeated names use the ID of the intended record.

```python
import genealib

source = "examples/kennedy/kennedy.ged"
candidates = genealib.tree_data(source, find="JFK")["people"]
for row in candidates:
    print(row["id"], row["name"], row["facts"][:1])

chosen = [p for p in candidates if p["name"] == "John F. Kennedy"]
if len(chosen) != 1:
    raise ValueError("Review the candidates before continuing.")
result = genealib.tree_data(source, focus=chosen[0]["id"],
                            scope="ancestors", generations=1)
assert len(result["people"]) == 3
```

A selector such as `focus` first accepts a generated ID. Otherwise it tries a normalized exact name, then the name picker. Multiple hits raise an ambiguity error. Unknown names also raise an error. A lookup with `find` simply returns the candidates.

Repeat the lookup if you change the order of the files, the records, the privacy settings or [matching](matching.md). Use the same language for both steps. The code `es` selects Spanish, `ca` Catalan, `ru` Russian and `en` English. With translated data the same person's displayed name can change.

## Find a document, place or phrase

```sh
genealib tree examples/royals/britain.ged --search "Magna Carta" --data local/charter.json
```

Open John's entry in the JSON. The biography and its illustrations explain the match. A keyword search checks names, displayed facts, notes, media descriptions, references, associated family information and relationship terms. It reads the descriptions supplied in the file. It cannot read text embedded in the pixels of a scan.

For a private alias, a GEDCOM can mark a `NAME` record with `2 _GENEALIB_SEARCH_ONLY Y`. It is available through the name picker and `find` in the full edition. Keyword search excludes that name record. The text can still occur in other fields, the original file or full HTML. [Review what you share](sharing.md).

## Search inside or beyond a branch

With Leo as the reference, Ruth is his first cousin. She is outside the direct line. This example searches both ways.

```python
import genealib

source = "examples/demo.ged"
branch = dict(focus="Leo Bellmere", scope="direct", partners=False)
all_hits = genealib.tree_data(source, **branch, search="first cousin")
assert [(p["name"], p["in_view"]) for p in all_hits["people"]] == [
    ("Ruth Mercer", False)
]
visible = genealib.tree_data(source, **branch, search="first cousin",
                             search_scope="visible")
assert visible["people"] == []
```

```sh
genealib tree examples/demo.ged --focus "Leo Bellmere" --scope direct \
  --no-partners --search "first cousin" --search-scope visible
```

Without `search`, a name lookup within a selection only returns people in that selection. Supply `find` and `search` together to require both matches. The keyword scope then controls whether the search can go beyond the selection.

## Turn a hit into an export

Run a new query with the chosen ID as `focus`, or two IDs in `compare`. Inspect the selection **without the lookup terms**. The resulting report describes the diagram. Passing only a keyword to a regular HTML export starts the viewer with that query. A vector export still draws the selected tree.

For maps, `search` has its own meaning. It filters [events by participant, place or event type](maps.md).
