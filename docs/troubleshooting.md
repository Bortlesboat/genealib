# Troubleshooting

First run these commands in the same terminal or job as the failing command, from the checkout root.

```sh
python -m genealib --help
python -m genealib tree examples/demo.ged --find Ruth
```

The second command should print JSON with Ruth Mercer in `people`. If it succeeds, try your input without filters and add one setting at a time.

## Installation and rendering

| Symptom | What to check |
| --- | --- |
| `command not found: genealib` | Try `python -m genealib --help`. If that works, activate the environment or add the tool's bin directory to your shell path. For uv, run `uv tool update-shell` and start a new terminal. |
| `No module named genealib` or missing `py_mini_racer` | Check `sys.executable` in the target interpreter and [install the package](installation.md) there. A separate CLI tool environment cannot provide imports for a notebook. |
| Validation asks for Node.js | Run `node --version`. The strict validator needs Node.js 18 or newer. Use `tree_data` to explore the file while diagnosing the validator. |
| Strict validation fails on a file that opens | Check the first reported reference. Confirm unique IDs, existing targets and reciprocal person and family links. Work on a copy. The viewer accepts some incomplete relationships. |
| PDF or SVG tree export requests Chrome or Chromium | Set `GENEALIB_CHROME` to the executable and check it runs under the same account. Retry a small tree. Interactive HTML and map exports use a different path. |
| `view` saves a page but the browser does not launch | Open the reported path manually or use `--no-open` for a headless job. |
| Pictures are missing | Check the relative `FILE` from the media root, filename case and the content setting. A privacy edition omits images. See [portraits](user_guide/trees.md#include-portraits-and-documents). |

## Selection and relationships

| Symptom | What to do |
| --- | --- |
| `Ambiguous person` or `Unknown person` | Run `tree --find` in the same language and edition. Check the dates and relatives, then use a current report ID. For matches across files use file-qualified keys instead. |
| A keyword finds someone outside the branch | Check `in_view`. Set `--search-scope visible` or `search_scope="visible"` to limit results. |
| The exported tree contains more people than the lookup | A name or keyword filter does not crop a drawing. Use `focus` or `compare` and check the report without the lookup. Choose `selection_only` for a limited HTML export. |
| A branch changes after adding a file | Check the input order and automatic matches. Repeat approved pairs and resolve the names again. |
| `Choose an ancestor shared by both people` | Run the comparison without `through` and inspect `comparison.ancestors`. Choose a meeting point reached independently by both people. Omit `scope` when using `through`. |
| A branch will not expand | Choose `ancestors` or `descendants`. Start with a visible ID from `expandable` and repeat prior expansions in order. |
| `Y tracing is unavailable for this person` | Check the recorded role and tracing flags. Use the available line or review the source evidence. [Lineage rules](user_guide/relationships.md#trace-y-and-mitochondrial-lines) explain where tracing stops. |

## Maps and output files

- **No matching events.** Call `map_data` without filters. Check for events with a place, then add the selection, event type, period and bounds one by one. `generation` requires a reference person. `generations` requires a directional branch.
- **Events but no pins.** Remove bounds and check `missing`. A vector map requires at least one valid coordinate pair. `place="?"` deliberately selects unlocated events.
- **Coordinates skipped.** Compare the original `PLAC` spelling, ensure latitude and longitude are JSON numbers and remove contradictory or repeated rows. Check `imported` on the affected event.
- **JSON decoding fails.** Only `tree` without destinations prints a JSON report. Check the exit status, read stderr separately, then load the file supplied to `--data`. A locations template contains an array.
- **Destination rejected.** Use a separate writable path for every input and output. Choose `.json` for reports and `.html`, `.pdf` or `.svg` for exports. Reserve `--selection-only` for tree HTML and `--print-mode` for PDF.
- **Old files after an error.** Generate into a fresh directory. A previous output can survive an unsuccessful job. Confirm each result belongs to the current invocation.

When reporting a bug, include the installed version, command or call, operating system and the smallest example that reproduces it. Prefer a bundled example. Remove personal records, file paths and private attachments before posting publicly.
