# Analysis artifacts

`analysis.json` is the saved output consumed by the frontend. It contains
the corpus profile, run parameters, ranking, evidence explanations,
candidate sequences, and null distributions for the first six ranked
candidates. `cords.json` is a larger companion index with every cord of
all 600 fichas plus the QU1001 reference; the frontend's Explorar tab
loads it on demand. Generate both with the command in `pipeline/README.md`.

This directory contains derived analysis, not source corpus files. Confirm
the event's distribution rules before publishing derived results.
