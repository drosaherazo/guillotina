# Guillotina

Cut lab scans of half-frame film into single frames. Drop scans or a zip, get back a zip with every frame, named `scan_A.jpg`, `scan_B.jpg` and onwards, like the sides of a record.

**Your photos never leave your device.** Everything runs in your browser, the page makes no request to any other site, and a Content-Security-Policy enforces it. See [ADR 0001](docs/adr/0001-photos-never-leave-the-browser.md).

Live at <https://guillotina.therandomcollection.co>. Available in English, Spanish, Italian and Portuguese.

## What it does

- Reads JPEG, PNG and WebP scans, loose or inside zips (folders are kept).
- Handles Pairs and Strips, landscape or portrait. Frames keep the orientation of the scan; nothing is rotated.
- Finds the Gaps between frames and trims the Borders. When a scan shows no clear Gap, it cuts it into equal half-frame-sized pieces.
- Lists any file it could not process, with the reason.
- Installs as an app from the browser (Add to Home Screen, or the install button on desktop) and works with no network once it has been opened once.

The vocabulary is defined in [GLOSSARY.md](GLOSSARY.md).

## On every screen

The page is built mobile first and checked in the browser at 320, 390, 768, 1280 and 1920 px and on a phone in landscape, in light and dark mode: nothing scrolls sideways, every touch target is at least 44 px, and all text meets WCAG AAA contrast. The look and its rules are in [docs/brand.md](docs/brand.md).

<p>
  <img src="docs/screenshots/phone-390.png" alt="Guillotina on a phone after cutting a Batch, light mode" width="200" />
  <img src="docs/screenshots/phone-390-dark.png" alt="The same screen in dark mode" width="200" />
  <img src="docs/screenshots/laptop-1280.png" alt="Guillotina on a laptop: the name and the load card side by side, the result and the tracklist below" width="420" />
</p>

More sizes in [docs/screenshots](docs/screenshots): 320 px, phone landscape, tablet, laptop in dark mode and a 1920 px desktop.

## Development

Requires Node 24.

```sh
npm ci
npx playwright install chromium
npm run dev        # local dev server
npm test           # unit tests (Vitest)
npm run test:e2e   # accessibility, privacy, offline and responsive checks on the production build (Playwright + axe)
npm run typecheck
SCREENSHOTS=1 npx playwright test e2e/responsive.spec.ts   # refresh docs/screenshots
```

Every push to `main` that passes the checks deploys to GitHub Pages.

The service worker exists only in the production build (`npm run build && npm run preview`), never in `npm run dev`. A new deploy reaches people who already have the app the next time they open it after closing every Guillotina tab: it never swaps files under an open tab.

## Structure

```
src/core/      shared contracts between the modules
src/cutter/    finds the Frames in a Scan (pure, no DOM)
src/pipeline/  Batch in, Bundle out: unzip, decode, crop, name, zip (Web Worker)
src/ui/        the page: drop zone, progress, languages, accessibility, styles
e2e/           checks on the production build
docs/brand.md  colours, type, shape, layout and voice: read before changing the look
```

## License

[MIT](LICENSE)
