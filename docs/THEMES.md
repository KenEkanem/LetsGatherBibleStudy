# Colour themes

The site has four colour themes. Visitors choose one with the theme switch in the header, the phone menu or the admin area. The choice is saved on their device and applied before the page draws, so there is no flash of the wrong colours.

| Theme | Setting | Character |
|---|---|---|
| White | `white` (default) | Clean white pages with a gold accent |
| Warm | `warm` | Cream pages, the same gold accent |
| Baby Blue | `blue` | The owner's chosen colour, Baby Blue `#95B9C7`, as a calm light theme |
| Dark | `dark` | Dark pages for low light, gold accent |

All colours live in `src/styles/global.css` as CSS custom properties. White defines every one; the other themes only set the ones that differ. Components never use raw colours; they use these names, so a theme controls the whole site, public pages and admin alike.

## Colour names

| Name | Used for |
|---|---|
| `--canvas` | Page background |
| `--sidebar` | Footer, admin sidebar and tinted sections |
| `--panel`, `--panel-soft` | Cards, forms, menus; softer panels and input fields |
| `--card-edge`, `--line`, `--line-strong` | Card borders, dividers, input and button borders |
| `--hover`, `--glass`, `--overlay` | Hover tint, the frosted header, the dimmed page behind the menu |
| `--ink`, `--ink-soft`, `--muted` | Main text, secondary text, quiet details |
| `--accent`, `--accent-ink`, `--accent-hover` | Main buttons and selected items, their text, their hover |
| `--brand` | The theme's signature colour: tags, highlights, the banner Search button |
| `--brand-soft`, `--brand-deep` | Tinted badge backgrounds; signature-coloured text that stays readable |
| `--brand-light`, `--brand-shade`, `--brand-ink` | The glow on dark photos, gradient ends, text placed on `--brand` |
| `--dawn-1` to `--dawn-3` | The soft bands of the sunrise above the home page footer |
| `--error`, `--success`, `--notice`, `--notice-error`, `--invalid` | Messages and form errors |

## Baby Blue palette

| Name | Colour | Notes |
|---|---|---|
| `--canvas` | `#f4f8fa` | Barely blue white |
| `--sidebar` | `#e4eef2` | Light blue band |
| `--panel` | `#ffffff` | Cards stay white for reading |
| `--panel-soft` | `#ecf3f6` | Inputs and soft panels |
| `--card-edge` / `--line` / `--line-strong` | `#cfdee5` / `#d9e5ea` / `#a9c2cc` | Blue grey borders |
| `--ink` | `#12232b` | Deep blue slate text |
| `--ink-soft` | `#2f4752` | |
| `--muted` | `#4f6873` | |
| `--accent` / `--accent-hover` | `#2c5869` / `#214756` | Buttons, with white text |
| `--brand` | `#95b9c7` | Baby Blue itself |
| `--brand-soft` / `--brand-deep` | `#d9e9ef` / `#2b5a6c` | Badge background and text |
| `--brand-light` / `--brand-shade` / `--brand-ink` | `#cfe4ec` / `#6a97a9` / `#12232b` | Banner glow, gradients, text on Baby Blue |
| `--dawn-1` to `--dawn-3` | `#dceaf0`, `#cfe1e9`, `#e2e6f3` | A blue dawn above the footer |

Baby Blue is a light colour, so it is used for surfaces, tags and highlights, never for text. Text and buttons use deeper blues drawn from the same hue.

### Contrast (WCAG 2.2 AA)

Measured for the Baby Blue theme:

| Pair | Ratio | Needed |
|---|---|---|
| Main text on the page | 15.1:1 | 4.5:1 |
| Secondary text on the page | 9.2:1 | 4.5:1 |
| Muted text on the page / white cards / soft panels / footer | 5.5 / 5.9 / 5.3 / 5.0:1 | 4.5:1 |
| White text on buttons (and on hover) | 7.8:1 (10.0:1) | 4.5:1 |
| Buttons against the page | 7.3:1 | 3:1 |
| Accent text on the page / on badge backgrounds | 7.1 / 6.1:1 | 4.5:1 |
| Text on Baby Blue (banner Search button) | 7.7:1 | 4.5:1 |
| Error text / success text on its panel | 6.7 / 5.5:1 | 4.5:1 |

Automated accessibility checks (axe) run in the browser tests on every main page and the admin area in Baby Blue, and on a study page in every theme.

## The gold detail

Gold stays the signature accent of White, Warm and Dark. In Baby Blue every accent becomes blue, with one exception: the gold dot in the Let's Gather logo, which is part of the mark itself and stays the same in every theme.

## Adding a theme

1. Add a `:root[data-theme='name']` block in `src/styles/global.css` with the colours that differ from White.
2. Add it to the list in `src/components/ThemeSwitch.astro`, with an icon from `src/components/icons.ts`.
3. Check every text pair against the contrast table above, and add the theme to the theme test in `tests/e2e/site.spec.ts`.
