# Frontend

Vue 3 + Vite interface for exploring the saved QuipuRank analysis. It loads
`public/data/analysis.json` and never runs corpus analysis in the browser.

The cord visualizer is a port of the project's reference implementation
(`quipu.html` at the repository root), drawn as a flat 2D diagram: plain
color lines for cords (no borders or gradients) and knots with a clear
black outline, placed by decimal position. It lives in the dedicated
Explorar tab as a full-viewport workspace (`src/components/QuipuWorkspace.vue`);
every other view links into it instead of embedding a viewer.

The workspace restores the reference visualizer's structure:

- Views (icon controls with hover tooltips): Cuerdas (pan/zoom canvas),
  Grupos (cards per recorded group), Patrones (floating panel over the
  highlighted canvas: repeated values, color runs, progressions), Números
  (digit grid with a sticky axis and per-group blocks) and Comparar
  (stacked strips aligned by position with group bands, difference dots
  and a delta table).
- Layers: Colores, Valores, Nudos, Subsidiarias and Segmento, applied
  consistently across the cord views.
- Selection outlines the whole cord — number, color and value labels
  included — and never dims the selected cord, even outside the best-fit
  segment.
- Dense fichas hide labels that would overlap; zooming in reveals them,
  with rotated values centered on each cord's axis.

Structure:

- `src/views/` — Overview, Ranking, Validation, the full-viewport
  Visualizer workspace, and the paper-like Method view
- `src/components/` — workspace, null-distribution plot, tooltips, code
  blocks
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
