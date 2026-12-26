# THE MCU TIMELINE

A cinematic, fan-built Marvel Cinematic Universe chronological viewing companion covering **Phases 1–6** (Infinity Saga and Multiverse Saga). Built with plain HTML5, CSS3, and Vanilla JavaScript — no frameworks, no backend, and no external image dependencies.

## Features

- **89 chronological entries** (films, series, special presentations, and announced upcoming projects) ordered by in-universe story chronology following the Disney+ MCU timeline, with release status, phases, runtimes, episode counts, and Rotten Tomatoes critic ratings where available.
- **Watch tracking** saved privately in `localStorage`: Mark Watched / Unwatched, interactive episode checklists with automatic series completion, Continue Watching, phase progress bars, overall completion percentage, watched runtime, and episode count.
- **Search & filters**: title/character/year search, All / Films / Series / Specials / Watched / Unwatched chips, phase filter, chronological / alphabetical / story year / rating sorting, Clear Filters, Expand All Details, and an empty-state message.
- **Every card includes**: timeline number, original locally generated poster artwork (with graceful fallback), title, phase, story year, saga, content type, description, rating, runtime or episode count, Mark Watched button, expandable details, Disney+ search link, and YouTube trailer search link. Upcoming projects are clearly flagged.
- **Characters**: 11 hero profiles with roles, descriptions, original portraits, and clickable links to relevant timeline titles.
- **Infinity Stones**: all six stones with signature colors, powers, key appearances, and timeline cross-links.
- **Major Events**: chronological turning points from World War II and the Battle of New York through the Blip, the multiverse fractures, and the Doomsday collision.
- **Watch Guides**: six curated interactive filters — New to Marvel, Infinity Saga, Multiverse Saga, Iron Man, Spider-Man, and Captain America.
- **Binge Planner**: interactive dialog with start date, hours per day, movies-only or all content, saga choice, skip-watched option, day-by-day schedule, and estimated completion date.
- **Character Quiz**: 12 multiple-choice questions with instant answer feedback, explanations, score, rank, personal best, and Play Again.
- **Fan Theories**: expandable Confirmed / Speculative cards with evidence, counterpoint, and related title links.
- **Comics to Read**: Extremis, Civil War, Planet Hulk, House of M, and The Infinity Gauntlet with official Marvel.com links and related timeline entries.
- **Responsive & accessible**: works down to 320px with swipeable navigation, no horizontal overflow, semantic landmarks, skip link, visible focus styles, ARIA labels, reduced-motion support, lazy-loaded images, and keyboard-friendly dialogs.

## Project structure

```text
mcu-timeline/
├── index.html          # Semantic page markup and dialogs
├── styles.css          # Cinematic dark theme + responsive layout
├── data.js             # Verified timeline and supporting datasets
├── script.js           # Rendering, interactions, artwork, and localStorage
├── assets/
│   ├── logo.svg        # Site emblem / favicon
│   ├── poster-fallback.svg
│   └── stones/         # Six original Infinity Stone icons
└── README.md
```

All poster, portrait, and comic cover artwork is **original vector art generated locally** by `script.js` — no official theatrical posters or third-party image hotlinks, so the site works offline and avoids broken images or licensing issues.

## Open locally

1. Keep the `mcu-timeline` folder intact (all paths are relative).
2. Double-click `mcu-timeline/index.html` to open it in your browser, or drag the file into a browser window.
3. Optional: serve the folder locally for a true web origin (recommended if your browser restricts `localStorage` on `file://` URLs):

   ```powershell
   cd mcu-timeline
   # Python (if installed)
   python -m http.server 8000
   # then visit http://localhost:8000
   ```

Your watch progress is stored per-browser/origin in `localStorage` under the key `mcuTimelineProgressV1`. Use **Reset Progress** in the hero section to clear it (with confirmation).

## Deploy to GitHub Pages

1. Create a GitHub repository (public or private with GitHub Pages enabled).
2. Upload or push the **contents of `mcu-timeline/`** (`index.html`, `styles.css`, `data.js`, `script.js`, `assets/`, `README.md`) to the repository root. Alternatively, push the `mcu-timeline/` folder itself and choose that folder as the Pages source.
3. In the repository, go to **Settings → Pages**.
4. Under **Build and deployment**:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main` (or your default branch)
   - **Folder:** `/ (root)` — or `/docs` if you placed the site in a `docs` folder
5. Click **Save**. After a minute or two, your site is live at `https://<username>.github.io/<repository-name>/`.
6. To update the site later, commit changes to the same branch; GitHub Pages redeploys automatically.

Because every asset uses a relative path, the site also works when deployed to a repository subpath (`/<repo>/`) or a custom domain.

## Data notes

Chronology and release status were verified in December 2026 against the Disney+ MCU timeline order, Wikipedia's [MCU Timeline](https://en.wikipedia.org/wiki/Marvel_Cinematic_Universe_timeline) and [Phase Six](https://en.wikipedia.org/wiki/Marvel_Cinematic_Universe:_Phase_Six) articles, and [Rotten Tomatoes' MCU chronological guide](https://editorial.rottentomatoes.com/guide/marvel-movies-in-order/). Critic scores shown are Rotten Tomatoes Tomatometer percentages; upcoming titles have no rating. Multiverse-set titles (`Loki`, `What If...?`, `Werewolf by Night`, `Deadpool & Wolverine`, `The Fantastic Four: First Steps`) are labeled with their story setting or placement caveat.

## Disclaimer

Unofficial, non-commercial fan project. Marvel, the MCU, and all character and title names are trademarks of Marvel Characters, Inc. No official artwork or copyrighted images are bundled with this project.
