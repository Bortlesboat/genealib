SPHINXBUILD ?= sphinx-build
SPHINXOPTS ?= -W --keep-going
PYTHON ?= python

.PHONY: html clean check linkcheck

html:
	$(SPHINXBUILD) -M html . _build -a $(SPHINXOPTS)

clean:
	$(SPHINXBUILD) -M clean . _build

check: html
	cd .. && $(PYTHON) docs/check_examples.py

linkcheck:
	$(SPHINXBUILD) -M linkcheck . _build $(SPHINXOPTS)
