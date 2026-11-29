# Analysis pipeline

The Python package in `quipu_rank/` reads the manually acquired Medium
corpus and Huánuco reference SQLite databases. It writes deterministic
analysis data to `artifacts/analysis.json` and a copy to the Vite public
directory for static frontend use.

Run from the repository root:

```sh
uv sync
uv run quipu-rank --permutations 1000 --seed 42
```

The pipeline retains only level-1 cords in candidate sequences. Each
permutation moves a complete level-1 cord bundle with its descendants
within its own quipu. It searches contiguous windows for the documented
Huánuco group lengths, leaves missing values unevaluated, and applies
Benjamini-Hochberg correction to empirical p-values.

The analysis is exploratory: the weights and matching rules are declared
in the JSON artifact and should be reviewed with domain experts. Statistical
compatibility is not evidence of translation or historical equivalence.
