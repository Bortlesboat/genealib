# Matching across files

To see how two families connect, pass both GEDCOMs to the same command or function. Genealib creates a combined view in memory. The files on disk stay separate. Unconnected families can appear side by side.

## Combine three royal trees

On [Genealib](https://genealib.com/en/), open **Combine sample trees** and select **British monarchy**, **Spanish monarchy** and **Romanov dynasty**. Click **Open combined tree**. The three families share relatives, so you can move between them in one tree of 1,216 people. Start at Queen Victoria, then click **Fit tree** to see all 613 families.

![A close-up of Queen Victoria and her family in the combined tree](../screenshots/combined-royals.webp)

To explore the same three files offline, open the HTML file produced by this command.

```sh
genealib tree examples/royals/britain.ged examples/royals/spain.ged \
  examples/royals/romanov.ged --white-background -o local/royals.html
```

## Look for shared identifiers

```sh
genealib tree examples/royals/britain.ged examples/royals/spain.ged \
  --match-none --data local/combined.json
```

```python
import genealib

sources = ["examples/royals/britain.ged", "examples/royals/spain.ged"]
report = genealib.tree_data(sources)
print(report["matched"], len(report["people"]), len(report["families"]))
print(len(report["suggestions"]))
```

These files link 430 people and 258 family groups by default. The result contains 1,074 people and 571 families. A matched person counts once even if present in three files. Always start with an unrestricted report when comparing totals.

| Identifier | Meaning | Where to use it |
| --- | --- | --- |
| `@I4@` | A GEDCOM record pointer, local to its file | Read links in the source |
| `1:I4` | Pointer from input number 1, without the `@` characters | Pass as part of a reviewed match pair |
| `person-4` | Generated ID in a particular import | Use for focus, comparison, expansion, map selection and report joins |
| `UID`, `_UID`, `EXID` | Persistent identity evidence | Supply in the GEDCOM for automatic linking |

An unambiguous shared `UID` or legacy `_UID` links a person automatically. An `EXID` needs a matching issuing authority's `TYPE` URI. Identical local pointers across two files establish no identity. `--match-none` leaves these automatic matches in place.

A shared family `UID` can consolidate two `FAM` records. Without a family identifier the importer needs both partners identified across files and the same single recorded marriage date. Connecting two records for a child can bring both parents into the same tree without asserting a marriage.

## Review a candidate from start to finish

This small experiment makes two temporary files. Both describe the same fictional person under different local IDs. The records have matching birth facts and no shared persistent identifier.

```python
from pathlib import Path
from tempfile import TemporaryDirectory
import genealib

with TemporaryDirectory() as folder:
    sources = []
    for key in ("A", "B"):
        path = Path(folder) / f"{key}.ged"
        path.write_text(
            f"0 HEAD\n0 @{key}@ INDI\n1 NAME Ada /Test/\n"
            "1 BIRT\n2 DATE 1901\n2 PLAC Sample Town\n0 TRLR\n",
            encoding="utf-8",
        )
        sources.append(path)

    before = genealib.tree_data(sources, matches="none")
    assert len(before["people"]) == 2
    candidate, = before["suggestions"]
    print(candidate["pair"], candidate["reasons"], candidate["conflict"])
    assert candidate["pair"] == ["1:A", "2:B"]

    # The two records describe one person by construction in this example.
    reviewed = [("1:A", "2:B")]
    after = genealib.tree_data(sources, matches=reviewed)
    assert len(after["people"]) == 1
    assert after["matched"]["people"] == 1
    genealib.export_tree(sources, "local/joined.html", matches=reviewed)
```

For two files named `A.ged` and `B.ged` with those IDs, use the following commands.

```text
genealib tree A.ged B.ged --match-none --data local/review.json
genealib tree A.ged B.ged --match 1:A 2:B --data local/checked.json -o local/joined.html
genealib map A.ged B.ged --match 1:A 2:B --data local/events.json
```

Use your own file names and keys. Review the reasons, dates, places and relatives behind each candidate. A name or a birth year can fit several relatives. Identical names can still appear with conflicting dates. Missing facts provide no evidence either way.

## Choose a policy and repeat it

- **Automatic identifiers only** is the default. Pass `matches="none"` or `--match-none` to make the choice explicit.
- **Specific pairs** use a list of two-item pairs in Python or repeated `--match LEFT RIGHT` on the command line. You can supply a verified pair even if absent from the suggestions. A match group can contain at most one person from each file.
- **All compatible suggestions** uses `matches="all"` or `--match-all`. It favors stronger candidates in the current review. Ties and newly suggested relatives can remain unresolved. Inspect the remaining suggestions and any parentage conflicts afterwards.

Each call imports afresh. Keep the input order and repeat the same policy for map and tree exports. Once you accept a match, run name lookups again. [Privacy modes](sharing.md) allow only automatic identifier matches.
