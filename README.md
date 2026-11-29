# QuipuRank

QuipuRank explores which archaeological quipus show structural patterns
most compatible with the Huánuco reference model. It makes the search and
its uncertainty inspectable; it does not claim to translate quipus or
establish historical equivalence.

The project has two parts:

- `frontend/`: Vue 3 + Vite research interface. It loads persisted JSON
  artifacts and never runs corpus analysis in the browser. The dedicated
  Explorar tab is a full-viewport cord workspace over the same data.
- `pipeline/`: Python analysis package managed with `uv`. It profiles the
  local SQLite corpus, searches model-shaped segments, validates ordering
  with within-quipu permutations, and exports machine-readable results.

The frontend reads through `frontend/src/api/analysis.ts` using the shared
types in `frontend/src/types.ts`. That boundary is intentionally small so a
future HTTP backend can replace the static JSON loader without coupling
components to transport details.

## Requirements

- Python 3.11 or newer and [`uv`](https://docs.astral.sh/uv/)
- Node.js 20 or newer and npm
- The source corpus and Huánuco reference downloaded manually

## Data acquisition

Download the official Open Quipu **Medium** SQLite edition and the official
Huánuco reference SQLite file from the resources linked by the
[hackathon information](https://hackatonquipu.com/bases) and
[Open Quipu repository](https://github.com/open-quipu/quipus). Place them
at:

```text
data/open-quipu/quipus/medium/quipus.sqlite
data/huanuco/huanuco.sqlite
```

Source data are ignored by Git. Do not publish or redistribute corpus files
unless the event and source licenses permit it. The included `data/README.md`
describes the expected local layout.

The checked-in analysis output is a derived artifact from the corpus that
was present at generation time. Check the event rules before redistributing
derived results as well.

## Setup and run

Install Python dependencies and run the pipeline from the repository root:

```sh
uv sync
uv run quipu-rank --permutations 1000 --seed 42
```

The pipeline writes the canonical output to `artifacts/analysis.json`, a
cord index for every ficha in the corpus to `artifacts/cords.json`, and
frontend copies under `frontend/public/data/`. Override source paths or
output locations with `--corpus`, `--reference`, `--output`,
`--public-copy`, `--cords-output`, and `--cords-public-copy`.
`--permutations` and `--seed` control reproducibility.

Run the web interface:

```sh
cd frontend
npm install
npm run dev
```

Create a static production build with `npm run build`.

## What the analysis does

1. Reads the Medium corpus and excludes the reference quipu from candidate
   search (the Huánuco model is loaded from its separate database).
2. Creates ordered primary-cord sequences per quipu. A level-1 cord and
   descendants are treated as one permutation unit; different quipus are
   never mixed.
3. Searches contiguous windows with the documented model group lengths
   `[2, 4, 1]` and `[6, 9, 1]`. Numeric, positional, color-pattern,
   structural, and coverage values remain separately available.
4. Runs the same complete search on every within-quipu permutation and
   computes empirical p-values and Benjamini–Hochberg adjusted values.
5. Writes a ranking, explanations, top-candidate cord sequences, and null
   distributions for the first six candidates as JSON, plus a cord index
   (`cords.json`, about 10 MB) covering all 600 fichas for the explorer.

The configured eligibility rule requires at least 16 primary cords and
80% value coverage. The initial scoring weights and the search rules are
heuristic, declared in the artifact, and should be reviewed with domain
experts. Missing values are not treated as zero. Color codes are compared
by within-group repetition patterns without assigning them a semantic
meaning. Ordinal order is not physical distance.

## Project map

```text
frontend/   Vue interface, static JSON input, and Vite configuration
pipeline/   Python corpus loading, scoring, permutation, and export
artifacts/  Persisted analysis output and its documentation
data/       User-downloaded source data; ignored by Git
docs/       Project requirements and hackathon notes
```

## Reproducibility and interpretation

Each artifact records the source checksum, corpus edition, algorithm
version, random seed, permutation count, parameters, and generation time.
Run the same source files with the same seed and parameters to reproduce
the numeric results. The generated timestamp and run metadata naturally
change between executions.

A permutation result is conditional on the chosen null model. A low
adjusted p-value indicates that the observed ordering is uncommon under
that model; it is not the probability that a historical interpretation is
true.

## Dependencies

Python dependencies are declared in the root `pyproject.toml` and locked
by `uv.lock`. The analysis uses NumPy; data loading uses Python's built-in
SQLite support. Frontend dependencies are listed in
`frontend/package.json`.

## AI-use declaration

AI assistance was used to inspect the project specification and scaffold
the analysis pipeline, Vue interface, and project documentation. The
analysis rules, results, and interpretations should be verified by the
team and domain reviewers before presentation.
