# GeneTropica landing page

Run `npm ci`, `npm run build`, and `npm run preview` in the web directory. Open [the assembled site](http://127.0.0.1:5196/). The film and article appear at the root. The dashboard and its assets use `/app/`.

The production build renders the English article into `dist/index.html` and loads the interactive controls in the browser. Vercel serves `dist` with the dashboard routes in `vercel.json`.
