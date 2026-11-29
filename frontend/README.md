# Frontend

Vue 3 + Vite interface for exploring the saved QuipuRank analysis. It reads
`public/data/analysis.json` and never runs corpus analysis in the browser.

From the repository root:

```sh
cd frontend
npm install
npm run dev
```

Build a static production bundle with `npm run build`. Refresh the JSON
copy after regenerating results with `uv run quipu-rank`.
