# Guillotina brand

Guillotina looks like a neobrutalist sticker sheet laid over a strip of film: flat, loud cards with thick ink outlines on a violet ground, framed top and bottom by a film rebate. This page holds the rules that keep it that way. The values themselves live in [`src/ui/styles.css`](../src/ui/styles.css); this page names them and says when to use each one, so the two never disagree.

`src/ui/styles.test.ts` checks the colour rules on every run. The e2e suite checks contrast, sizes and layout in the browser.

## Colour

Every colour is a token in the block between `/* tokens:start */` and `/* tokens:end */` in `styles.css`. No colour is written anywhere else. The unit test fails if one is.

| Token | Role |
| --- | --- |
| `--ground` | The page background. |
| `--on-ground` | Text sitting directly on the ground: the tracklist heading and the colophon. |
| `--focus` | Focus rings on the ground. Inside a card the ring is always `--ink`. |
| `--control-edge` | The edge of a control that sits on the ground (the language select), so its outline stays visible. |
| `--sprocket` | The holes in the film edges. Decorative. |
| `--ink` | Outlines, card text, the pill buttons and the side badges. |
| `--on-ink`, `--on-ink-accent` | Text on ink: button labels, and the lime of side badges and edge print. |
| `--cream` | Inner surfaces inside a card: the drop area, the progress track, the skipped list. |
| `--orange`, `--lime`, `--pink`, `--sky`, `--butter` | Card fills. Each card gets one flat fill. Text on a fill is always `--ink`. |

Rules:

- **Fills are flat.** No gradients, no transparency, no soft shadows. The striped progress value is the only pattern, made from two fills.
- **Every text pair meets 7:1** (WCAG AAA). Focus rings and control edges meet 3:1 against the ground. The unit test computes these from the tokens; add any new pair to it.
- **One fill per card, with neighbours different.** Use the fills already assigned before inventing a new role: hero orange, load lime, darkroom sky, prints pink, tracks butter, lime and sky.
- **Dark mode changes the ground only**: `--ground`, `--on-ground`, `--focus`, `--control-edge` and `--sprocket`. Cards, ink and fills stay exactly the same, so the page is recognisable in both modes. Never add a dark variant of a card fill.

## Type

Two families, both self-hosted from `public/fonts/` under the SIL Open Font License (licences next to the files). The Content-Security-Policy allows fonts from the site itself only, so a font from a CDN would not load.

| Role | Family | Settings |
| --- | --- | --- |
| Display: the name, panel headings, track titles, the load step | Archivo, variable | `font-stretch: var(--wide)` (125%), weight 800, or 900 for the name. Uppercase only for the name. |
| Body | Archivo, variable | Normal width, weight 400, 500 for lead lines, 700 for emphasis. 1.0625rem base, line-height 1.5. |
| Data: side badges, formats, counts, file paths, edge print, the language select | JetBrains Mono | 400 or 700. Tabular numbers where digits line up. |

Rules:

- One variable Archivo file covers display and body: the difference is width and weight, never a third family.
- Sizes are fluid. The name uses `11cqi` of its card so it never leaves the card at 320 px; headings use `clamp()` with container units. Do not set fixed pixel font sizes.
- The Latin subset covers Spanish, English, Italian and Portuguese. A new language with other scripts needs a new subset first.

## Shape

- **Outline:** `--line` (3px) of `--ink` on every card and on the drop area. Inner boxes (skipped list, chips) use 2px.
- **Radius:** `--radius-card` for cards, `--radius-inner` for boxes inside them, fully round (`999px`) for buttons, badges and the select.
- **Shadow:** only the hard offset `--shadow`, solid, never blurred, and only on things you can press: the pill buttons and the select.
- **Icons:** stroked line icons, 2 to 2.75 stroke, round caps, `currentColor`. No filled or multicolour icons.

## Components

- **Card** (`.card`): outline, card radius, one fill, `--ink` text. It is a size container, so what is inside adapts to the card, not the window.
- **Side badge** (`.side`): an ink pill with lime mono text, A1, A2, B1. It marks a step, like the sides of a record.
- **Pill button** (`.button`, `.drop__button`): ink with `--on-ink` text and a hard shadow. Lifts on hover with a pointer, sinks when pressed.
- **Drop area** (`.drop`): a cream box with a dashed ink outline inside the lime load card, holding the + mark, the pill button, the hint and the formats. The whole box is the button. It turns butter on hover and while files are dragged over the page.
- **Film edge** (`.edge`): an ink band with sprocket holes and lime mono print, at the top and bottom of the page.

## Layout and responsiveness

- **Mobile first** from 320 px. On phones the cards stack in reading order: hero, load, the active panel, tracklist.
- **From 64rem** the cards form a 12-column bento: hero (7) beside load (5), then the panels and the tracklist across the full width.
- **Container queries** shape the inside of cards (the prints panel splits into two columns when the card is wide enough), so the same card works in a narrow column and a wide one.
- **Gutters** include the safe-area insets, so nothing hides under a notch.
- **Hover only with a pointer** (`@media (hover: hover) and (pointer: fine)`). The "or drop them here" hint shows only there, because touch screens cannot drop files.
- **Touch targets** are at least 44 × 44 px.
- `e2e/responsive.spec.ts` checks all of this at 320, 390, 768, 1280 and 1920 px and on a phone in landscape, in both themes, before and after a Batch. `SCREENSHOTS=1 npx playwright test e2e/responsive.spec.ts` refreshes `docs/screenshots/`.

## Motion

The only motion is control feedback: a pill button lifts on hover and sinks when pressed. There are no entrance animations, idle loops, mascots or decorative movement. `prefers-reduced-motion: reduce` removes even the feedback transitions.

## App icon

`public/favicon.svg` is the mark: a Pair on a strip of film, in ink, pink, sky, lime and the sprocket violet. The installed-app icons in `public/icons/` are renders of it, never separate drawings: `icon-192.png` and `icon-512.png` are the favicon as is, `maskable-512.png` and `apple-touch-icon.png` put the same drawing on a full-bleed ink square, shrunk into the safe zone so Android and iOS can crop it to any shape. Redraw the favicon first, then render the PNGs again.

The web app manifest in `vite.config.ts` repeats two tokens, because a manifest cannot read CSS: `theme_color` is `--ink`, so the browser bar continues the film edge, and `background_color` is the light `--ground`, for the splash screen. Change them together with the tokens.

## Illustration

None. No mascots, characters or decorative drawings: the type, the colour and the film edge carry the identity.

## Voice

- Short, plain sentences, in each of the four languages.
- Use the words in [GLOSSARY.md](../GLOSSARY.md): Scan, Frame, Pair, Side, Batch, Bundle, Skipped file.
- Never say "upload" for picking files: nothing leaves the device ([ADR 0001](adr/0001-photos-never-leave-the-browser.md)). The control says "choose".
- The darkroom and record vocabulary ("In the darkroom", "Your prints are dry", "Tracklist", side A/B) is part of the brand. Keep it when writing new copy.
