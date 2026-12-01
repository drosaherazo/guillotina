# Guillotina

Cut lab scans of half-frame film into single frames. Drop scans or a zip, get back a zip with every frame, named `scan_A.jpg`, `scan_B.jpg` and onwards, like the sides of a record.

**Your photos never leave your device.** Everything runs in your browser, the page makes no request to any other site, and a Content-Security-Policy enforces it. See [ADR 0001](docs/adr/0001-photos-never-leave-the-browser.md).

Live at <https://guillotina.therandomcollection.co>. Available in English, Spanish, Italian and Portuguese.

## What it does

- Reads JPEG, PNG and WebP scans, loose or inside zips (folders are kept).
- Handles Pairs and Strips, landscape or portrait. Frames keep the orientation of the scan; nothing is rotated.
- Finds the Gaps between frames and trims the Borders. When a scan shows no clear Gap, it cuts it into equal half-frame-sized pieces.
- Lists any file it could not process, with the reason.

The vocabulary is defined in [GLOSSARY.md](GLOSSARY.md).

## Development

Requires Node 24.

```sh
npm ci
npx playwright install chromium
npm run dev        # local dev server
npm test           # unit tests (Vitest)
npm run test:e2e   # accessibility and privacy checks on the production build (Playwright + axe)
npm run typecheck
```

Every push to `main` that passes the checks deploys to GitHub Pages.

## Structure

```
src/core/      shared contracts between the modules
src/cutter/    finds the Frames in a Scan (pure, no DOM)
src/pipeline/  Batch in, Bundle out: unzip, decode, crop, name, zip (Web Worker)
src/ui/        the page: drop zone, progress, languages, accessibility
e2e/           checks on the production build
```

## License

[MIT](LICENSE)
