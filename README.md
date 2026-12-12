# Bench 100

A personal 16-week bench press program (goal: 100 kg) and the mobile training log that runs it. React, TypeScript and Vite, installable as a PWA, hosted free on GitHub Pages. No backend: your training data lives only in your phone's browser (IndexedDB), never in this repository.

## Deploy to GitHub Pages (one time)

1. Create a new repository on GitHub (public is fine, since it holds no training data). Example name: `bench100`.
2. Push this folder to it:
   ```bash
   cd bench100
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/<your-username>/bench100.git
   git push -u origin main
   ```
3. On GitHub, open the repository, then **Settings > Pages > Build and deployment > Source** and pick **GitHub Actions**.
4. Open the **Actions** tab. The "Deploy to GitHub Pages" workflow runs the tests, builds and publishes. When it goes green, the app is at `https://<your-username>.github.io/bench100/`.
5. Open that address in Chrome on your Android phone, then menu > **Install app** (or **Add to home screen**). It now opens full screen and works offline in the gym.

The build uses relative paths, so any repository name works without editing config.

## Updating the app

Edit the code, then commit and push to `main`. The workflow redeploys automatically. On the phone, the new version downloads in the background and applies the next time you open the app (it will not interrupt a workout). Your logged data is untouched by updates.

## Run locally

```bash
npm install
npm run dev      # development server
npm test         # unit tests for the progression engine
npm run build    # production build into dist/
```

## About your data

- Stored in IndexedDB in the browser you use, on that device only. The app asks the browser for persistent storage so it is not cleared automatically.
- Clearing Chrome's site data for the page, or uninstalling Chrome, deletes the log.
- Data does not sync between devices. A fully client-side app on GitHub Pages has no server to sync through, so use one phone as your training device.

## Project layout

- `src/program/plan.ts`: the 16-week program (every week, day, exercise, set, rep, RPE and percentage).
- `src/program/exercises.ts`: exercise library with technique cues and swap options.
- `src/engine/core.ts`: e1RM, training max, prescriptions, autoregulation rules, test-day attempts.
- `src/engine/analytics.ts`: volume, records and coaching insights.
- `src/lib/rpe.ts`: RPE chart, Epley and Brzycki formulas, rounding.
- `tests/engine.test.ts`: tests for the progression logic.
