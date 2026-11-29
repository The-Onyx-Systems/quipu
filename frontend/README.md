# Frontend

Vue 3 + Vite interface for exploring the saved QuipuRank analysis. It loads
`public/data/analysis.json` and never runs corpus analysis in the browser.

The cord visualizer in `src/components/QuipuViewer.vue` is a port of the
project's reference implementation (`quipu.html` at the repository root):
cylindrical ropes, knots drawn by decimal position, Ascher color codes with
their textual labels, subsidiary branches, zoom, pan and cord tooltips.

Structure:

- `src/views/` — Overview, Ranking, Validation, the full-viewport
  Visualizer workspace, and the paper-like Method view
- `src/components/` — embedded viewer, workspace, null-distribution plot,
  tooltips, code blocks
- `src/lib/` — quipu rendering primitives and formatting helpers
- `src/api/analysis.ts` — single loading boundary, ready for a future HTTP backend

The Explorar tab fetches `public/data/cords.json` (the full cord index)
lazily on first open, so the other views never download it. Every quipu in
the corpus can be selected there, plus the QU1001 reference.

From the repository root:

```sh
cd frontend
npm install
npm run dev
```

Build a static production bundle with `npm run build`. Refresh the JSON
copy after regenerating results with `uv run quipu-rank`.
