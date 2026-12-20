# Privacy and sharing

Choose what the recipient should be able to explore before choosing an output format. A diagram that opens on five people can still contain thousands of other records.

## What travels with an export?

| Output | Scope of the saved material |
| --- | --- |
| Regular tree HTML, including `view` | Entire imported edition. A branch, keyword or comparison sets the initial view. |
| Tree HTML with `--selection-only` | People in the selected diagram and associated records. The initial keyword is cleared. A selection of the full tree still contains the full tree. |
| Tree PDF or SVG | The diagram includes visible portraits and shields by default. Choose **Tree only** (`--content tree`) to omit images. Review any appendix, credits and metadata too. |
| Tree JSON | Matching records, relationships, facts, notes, citations and other [report fields](../reports.md). Keyword searches can reach outside a branch. Match suggestions can involve people beyond the results. |
| Map HTML | Full imported tree with the initial map settings. Map bounds and filters only set the view. |
| Map PDF or SVG | Rendered locations and counts. The title and points can disclose private information. |
| Map report or locations file | The full report includes participants and event details. The missing-place template contains original place labels, which can themselves contain addresses. |

## Choose a tree edition

**Full** is the default. It can include living people and restricted records. Two other editions limit the data before selection.

**Deceased names only** uses `filtered=True` or `--filtered`. It keeps eligible named people with an explicit or dated death in every matched record. Conflicting death evidence, restricted people and families, disputed child links and private details are omitted. Eligible primary names, their translations and family connections remain.

**Numbered placeholders** uses `anonymize=True` or `--anonymize`. It retains more family structure while replacing names without confirmed deaths in every matched record with labels such as *Private 1*. Restricted people and families are omitted. The remaining relationships can identify someone.

```python
import genealib

source = "examples/demo.ged"
for options in ({}, {"filtered": True}, {"anonymize": True}):
    result = genealib.tree_data(source, **options)
    print(options, len(result["people"]), len(result["events"]))
```

In this example the full edition has eight people. Filtering leaves six. Anonymizing keeps eight with two masked names. The limited editions have no events. They omit dates, alternate names, notes, media and citations. Select people by the names or IDs returned **in that edition**.

```sh
genealib tree examples/demo.ged --filtered --focus "Arthur Bellmere" \
  --scope descendants --generations all --selection-only -o local/limited.html
genealib view examples/demo.ged --anonymize --no-open -o local/numbered.html
```

Use one edition at a time. Neither can be combined with manual matches, match-all, recent filtering, chromosome views, media, portrait or profile content, a biography appendix or printed years. Automatic identifier links still apply. Map commands have no equivalent privacy editions.

## Check a handoff

1. Preview the exact selection and edition with `tree_data`, without a keyword or name filter. Check the people and families that remain.
2. For interactive tree HTML, set `selection_only=True` if the recipient should stay inside a branch. For a fixed drawing, choose SVG or PDF.
3. Open the exported file itself. Inspect notes, scans, source titles and the full picture behind each crop. A name hidden from a card can still occur in free text. Check labels, relationships, map points and the filename.
4. Send only the reviewed deliverable. Keep the original GEDCOM, raw reports, coordinate overlays and unreviewed pictures separate.
