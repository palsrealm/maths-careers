# Maths Careers (Grade 4 MVP)

A browser game (installable PWA, fully offline) that teaches grade 4 maths through a career-and-life simulation set in Toronto. The spec is the PRD doc "Maths Careers — PRD (Grade 4 MVP)".

**Play:** https://palsrealm.github.io/maths-careers/ — on a tablet, use "Add to Home Screen"; it then works offline. Every push to `main` is tested and deployed by `.github/workflows/deploy.yml`.

Art: [Fluent Emoji 3D](https://github.com/microsoft/fluentui-emoji) by Microsoft, MIT licence (`public/emoji/LICENSE.txt`).

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit, property and simulated-learner tests (Vitest)
npm run e2e        # end-to-end on the production build (Playwright; run `npx playwright install chromium` once)
npm run build      # static site in dist/ — deploy to any static host
```

## Layout

- `src/engine/` — topic-agnostic engine: pack contract (`types.ts`), seeded PRNG, mastery, placement, shift composer, careers, economy, retention. Imports nothing from packs.
- `src/packs/maths-g4/` — the grade 4 pack: 26 grade-4 skills, 15 foundation skills, 5 careers, shop, life missions, story.
- `src/packs/stub/` — 3-skill spelling pack used by tests to prove the engine has no maths in it.
- `src/game/` — Dexie storage (PRD 8.2) and the game service that ties engine and storage together.
- `src/ui/` — React screens: onboarding and career guide, home, job board, shift, shop, life goals, parent screen.
- `tests/`, `e2e/` — Vitest and Playwright suites.

Add `?e2e` to the URL to expose the test hook (`window.__mc`) in a production build.
