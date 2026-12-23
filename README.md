# CleanSheet

**Live site: [cleansheet.deadlymind.com](https://cleansheet.deadlymind.com)**

A free online CSV and Excel cleaner that runs entirely in the browser. There is no backend, database, authentication or paid API: files are parsed, cleaned and exported on the user's device.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and the new one. The button in the header changes between them, and a cookie remembers the choice. This branch holds the classic design; the new one is in the branch [`new-design`](https://github.com/Deadlymind/cleansheet/tree/new-design). `.github/workflows/publish.yml` builds both and publishes them together, and `src/design/` explains how the change works.

## Features

- **Open files**: drag and drop or browse. Supports CSV, TSV and TXT (the delimiter is detected automatically) and Excel `.xlsx`, `.xlsm`, `.xls` and `.ods`, up to 100 MB.
- **Worksheets**: pick any worksheet in a multi-sheet workbook.
- **Spreadsheet preview**: a virtualized grid that handles large files. Double-click a cell or header to edit it, drag headers to reorder columns, drag header edges to resize, and search rows.
- **Cleaning tools**
  - Quick clean: trim, remove empty rows and columns, and remove exact duplicates in one step
  - Remove duplicate rows (on all columns or chosen ones, optionally ignoring case and spaces)
  - Remove empty rows and empty columns
  - Trim whitespace (collapse repeated spaces, remove line breaks and invisible characters)
  - Clean phone numbers: digits only, remove the country codes you list (`+44`, `0044`, or a bare code when the length matches), optionally add a trunk `0`, drop extensions
  - Change case: UPPER, lower, Title, Sentence
  - Find and replace: plain text, whole cell, regex, or filling empty cells
  - Filter rows by a list of values or by condition (equals, contains, starts with, greater than, …), keeping or removing the matches
  - Sort rows
  - Rename, reorder and delete columns (column manager, header menu or drag and drop)
- **History**: undo and redo (Ctrl+Z / Ctrl+Y), jump to any step, or restore the original data.
- **Before and after stats**: rows, columns, duplicates, empty rows, empty cells and cells with extra spaces.
- **Export**: CSV (comma, semicolon, tab or pipe, with an optional Excel-friendly BOM) or XLSX.
- **Leading zeros are kept**: every value is stored as text, Excel number formats such as `00000` are respected on import, and XLSX exports keep zero-prefixed values as text.
- **Sample data**: a messy contact list (CSV) and a two-sheet sales workbook (XLSX).
- **Pages and SEO**: landing page, FAQ (with FAQPage JSON-LD), privacy policy, light and dark mode, Open Graph image, `sitemap.xml`, `robots.txt` and a web manifest.

## Tech stack

Next.js 16 (App Router, static export) · TypeScript · Tailwind CSS v4 · shadcn/ui (Radix) · SheetJS · PapaParse · Lucide icons · next-themes · Sonner

## Getting started

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Try http://localhost:3000/editor/?sample=contacts to load the sample data.

### Scripts

| Script              | What it does                                                         |
| ------------------- | -------------------------------------------------------------------- |
| `npm run dev`       | Starts the development server                                        |
| `npm run build`     | Builds the static site into `out/`                                   |
| `npm start`         | Serves `out/` locally (runs `npx serve`)                             |
| `npm run lint`      | Runs ESLint                                                          |
| `npm run typecheck` | Generates route types and runs `tsc --noEmit`                        |
| `npm run check`     | Runs lint, type check and build together                             |

## Configuration

| Variable               | Purpose                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL` | Your production URL, for example `https://cleansheet.example.com`. Used for canonical URLs, Open Graph, the sitemap and robots.txt. Defaults to `http://localhost:3000`. **Set it at build time.** |

```bash
NEXT_PUBLIC_SITE_URL=https://your-domain.com npm run build
```

On Windows PowerShell:

```powershell
$env:NEXT_PUBLIC_SITE_URL="https://your-domain.com"; npm run build
```

## Deployment

`next.config.ts` sets `output: "export"`, so `npm run build` produces a fully static site in `out/` that any static host can serve. The site uses trailing slashes (`/editor/` maps to `/editor/index.html`), so no rewrites are needed.

`scripts/fix-export.mjs` runs after every build (npm `postbuild`). Next.js 16 writes the per-segment link-prefetch files into nested folders when the build runs on Windows, which makes in-site link clicks request files that are not there. The script renames them to the file names the browser asks for. It does nothing on macOS and Linux, where the export is already correct.

### Vercel

1. Import the repository in Vercel. The Next.js preset is detected automatically.
2. Add the `NEXT_PUBLIC_SITE_URL` environment variable.
3. Deploy. Vercel serves the static export.

### Netlify

- Build command: `npm run build`
- Publish directory: `out`
- Environment variable: `NEXT_PUBLIC_SITE_URL`

### Cloudflare Pages

- Framework preset: None
- Build command: `npm run build`
- Build output directory: `out`
- Environment variables: `NEXT_PUBLIC_SITE_URL`, and `NODE_VERSION=20` if needed

### GitHub Pages

Deploy the `out/` folder, for example with the `actions/upload-pages-artifact` and `actions/deploy-pages` actions after running `npm ci && npm run build`. Add an empty `out/.nojekyll` file so the `_next` folder is served.

The site expects to be served from the root of a domain (a custom domain or a `username.github.io` repository). To serve it from a project subpath such as `/cleansheet`, add `basePath: "/cleansheet"` to `next.config.ts`, include the subpath in `NEXT_PUBLIC_SITE_URL`, and update the absolute asset paths in `src/app/manifest.ts` and the sitemap link in `src/components/site/site-footer.tsx`.

### Any other static host (S3, nginx, Apache, …)

Upload the contents of `out/`. Serve `404.html` for unknown paths. For nginx:

```nginx
location / {
  try_files $uri $uri/ $uri.html =404;
}
error_page 404 /404.html;
```

## Project structure

```
src/
  app/
    (marketing)/          Landing page, FAQ and privacy (shared header and footer)
    editor/               The cleaning workspace
    layout.tsx            Root layout, metadata, theme and toasts
    sitemap.ts, robots.ts, manifest.ts, icon.svg
  components/
    editor/               Workspace: grid, tool dialogs, stats, history, export
    landing/              Landing page dropzone
    site/                 Header, footer, logo, theme toggle
    ui/                   shadcn/ui components
  lib/
    data/
      parse.ts            CSV and Excel parsing (PapaParse and SheetJS), validation
      transforms.ts       Pure cleaning functions, each returning { dataset, changed, summary }
      phone.ts            Phone number normalisation
      stats.ts            Dataset statistics
      export.ts           CSV and XLSX export
      sample.ts           Generated sample files
public/og.png             Open Graph image
```

All transformations are pure functions over an immutable `Dataset` (`columns` plus string `rows`), so undo and redo are snapshots of previous datasets. History keeps the last 100 steps.

## Privacy

Nothing a user opens is sent anywhere. The app is static HTML, CSS and JavaScript. Files are read with the browser File API and exports are generated as local downloads. The only thing saved is the light or dark theme preference, in `localStorage`.

## Limitations

- Very large files (several hundred thousand rows with many columns) are limited by the browser's memory, because everything runs on the main thread.
- Formulas in Excel files are imported as their calculated values, and cell styling is not kept on export.
- When a CSV that contains values with leading zeros is opened in Excel, Excel may strip those zeros. Export to XLSX to keep them.
