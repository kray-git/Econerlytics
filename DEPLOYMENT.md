# Deployment Guide


This project is deployed on Vercel and uses Vite to compile the React/TypeScript source. The source stays in `src/` which is served from '/public'. Running `npm run build` generates a production `index.html` and its bundled JavaScript, CSS, fonts and other assets under the project-root `public/` directory. `vercel.json` explicitly sets `public` as the output directory, so Vercel serves the built frontend from there.

The app is static and read-only. It has no API routes or server-side secrets and its 2000–2025 dataset is compiled into the public client bundle. Python is used only for the optional offline data-preparation and baseline-evaluation scripts. The reproducibility inputs and scripts are documented in the root `README.md` and `inputs/README.md`.

## Vercel Dashboard

1. Extract this archive and push its contents to a Git repository. Ensure `package.json` and `vercel.json` are at the repository root. 
2. In Vercel, choose **Add New → Project** and import the repository.
3. Verify these project settings:
   - **Framework Preset:** Vite (or Other; the explicit commands below work either way)
   - **Root Directory:** this project folder
   - **Install Command:** `npm install`
   - **Build Command:** `npm run build`
   - **Output Directory:** `public`
4. Deploy. Vercel runs the build and serves the generated contents of `/public`.
5. For later updates, commit and push to the linked branch. Vercel builds and deploys each push.

The same build and output settings are already in `vercel.json`, but check the dashboard values if a project-level override is present.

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

Open the local preview URL and check the navigation sections, charts, country explorer, exports and world map. The map uses Esri ArcGIS tiles and therefore requires an internet connection. The first `npm install` requires internet access.

## What to upload for manual static hosting

Run `npm run build`, then upload the **contents** of the generated `public/` folder to the web root. Do not upload only `src/`, and do not point a static host at the TypeScript source folder.

## Troubleshooting

- **404 on the home page:** make sure Vercel's Output Directory is `public` and it contains the generated `index.html` after build. Confirm the Root Directory is where `package.json` lives.
- **Build fails before Vite starts:** use Node.js 22.12+ (or 20.19+) and run `npm install` again from the project root. Check `npm run typecheck` output for code errors.
- **Map background is blank:** the basemap uses `server.arcgisonline.com`; confirm network access and the provider's current tile service availability.
- **Old app after deployment:** verify that the latest commit is on the configured production branch, then redeploy and refresh the browser cache.

## Rebuilding the data bundle (optional)

The deployed React app does not run Python. To update/rebuild the data separately, install Python 3.10+ and run from the project root:

```bash
python scripts/build_data.py
python scripts/build_forecast.py
python scripts/export_csv.py
npm run build
```
