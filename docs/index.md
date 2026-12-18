---
myst:
  html_meta:
    description: Query GEDCOM files, compare relatives and export trees and maps with the Genealib command line and Python API.
---

# Genealib

Use the **command line** to turn a GEDCOM file into a diagram, a map or a JSON report. Use **Python** to check a selection, combine records and repeat an export across families. Both use the same genealogy code as the interactive viewer.

::::{grid} 1 1 2 2
:gutter: 2

:::{grid-item-card} Start here
:link: quickstart
:link-type: doc
Find the right Kennedy, follow one branch and save a tree you can open offline.
:::

:::{grid-item-card} Command line
:link: cli
:link-type: doc
Choose a command, see what it writes and learn which outputs you can combine.
:::

:::{grid-item-card} Python API
:link: api
:link-type: doc
Look up all seven public functions, their arguments, return values and errors.
:::

:::{grid-item-card} For agents
:link: agents
:link-type: doc
Resolve ambiguous names, inspect results and check files before handing them over.
:::

::::

```{include} README.md
:start-after: <!-- guide-index -->
```

```{raw} html
<p class="manual-files">
  <a href="llms.txt">Agent index</a> /
  <a href="llms-full.txt">Full manual as text</a> /
  <a href="reference.json">CLI and API as JSON</a>
</p>
```

```{toctree}
:hidden:
:caption: Getting started
:maxdepth: 1

installation
quickstart
agents
```

```{toctree}
:hidden:
:caption: Working with families
:maxdepth: 1

user_guide/search
user_guide/relationships
user_guide/matching
user_guide/trees
user_guide/maps
user_guide/sharing
tutorials/births
```

```{toctree}
:hidden:
:caption: Reference
:maxdepth: 1

cli
api
options
reports
troubleshooting
building
```
