# Deployment Guide

This project is deployed on Vercel and uses Vite to compile the React/TypeScript source. The source lives in the project-root `src/` directory. Running `npm run build` generates a production `index.html` and its bundled JavaScript, CSS, fonts, and other assets under the project-root `dist/` directory. `vercel.json` (and Vercel's default Vite preset) serves the built frontend from `dist`.

The app is static and read-only. It has no API routes or server-side secrets, and its 2000–2025 dataset is compiled into the client bundle. Python is used only for the optional offline data-preparation and forecasting scripts. The reproducibility inputs and scripts are documented in the root `README.md` and `inputs/README.md`.

## Vercel Dashboard

1. Push the repository contents to Git. Ensure `package.json`, `index.html`, `tsconfig.json`, and `src/` are at the repository root.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Verify these project settings:
   - **Framework Preset:** Vite
   - **Root Directory:** `./` (the project root folder)
   - **Install Command:** `npm install`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Deploy. Vercel runs the build and serves the generated contents of `dist/`.
5. For later updates, commit and push to the linked branch. Vercel builds and deploys each push.

If `vercel.json` is present in your repository, make sure its `outputDirectory` is set to `"dist"` (or removed so Vercel uses the Vite default) so it does not override the dashboard setting.

## Deploy with Vercel CLI

From the folder containing `package.json`:

```bash
npm install
npm run build
npx vercel
```

Follow the prompts to link or create a Vercel project. Select the current folder as the project root. For production deployment:

```bash
npx vercel --prod
```

## Local verification

```bash
npm install
npm run typecheck
npm run build
npm run preview
```

Open the local preview URL and check the navigation sections, charts, country explorer, exports, and world map. The map uses Esri ArcGIS tiles and therefore requires an internet connection. The first `npm install` requires internet access.

## What to upload for manual static hosting

Run `npm run build`, then upload the **contents** of the generated `dist/` folder to the web root. Do not upload only `src/`, and do not point a static host at the TypeScript source folder.

## Troubleshooting

- **404 on the home page:** Make sure Vercel's Output Directory is `dist` and it contains the generated `index.html` after build. Confirm the Root Directory is where `package.json` lives.
- **Build fails before Vite starts:** Use Node.js 22.12+ (or 20.19+) and run `npm install` again from the project root. Check `npm run typecheck` output for code errors.
- **Map background is blank:** The basemap uses `server.arcgisonline.com`; confirm network access and the provider's current tile service availability.
- **Old app after deployment:** Verify that the latest commit is on the configured production branch, then redeploy and refresh the browser cache.

## Rebuilding the data bundle (optional)

The deployed React app does not run Python. To update or rebuild the data separately, install Python 3.10+ and run from the project root:

```bash
python scripts/build_data.py
python scripts/train_tree_forecasts.py
python scripts/export_csv.py
npm run build
```
