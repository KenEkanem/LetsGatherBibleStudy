# Colour themes

The site has three colour themes. Visitors choose one with the theme switch in the header, the phone menu or the admin area. The choice is saved on their device and applied before the page draws, so there is no flash of the wrong colours.

| Theme | Setting | Character |
|---|---|---|
| Baby Blue | `blue` (main theme, the default) | The owner's chosen colour, Baby Blue `#95B9C7`, as a calm light theme. Study pages read on pure white with the blue kept for accents. |
| Warm | `warm` | Soft cream pages with Baby Blue accents; buttons stay dark |
| Dark | `dark` | Dark pages for low light, with Baby Blue accents |

New visitors get Baby Blue, or Dark if their device is set to dark mode. The earlier White theme was retired; anyone who had chosen it now gets Baby Blue.

All colours live in `src/styles/global.css` as CSS custom properties. Baby Blue defines every one; Warm and Dark set their own palettes on top. Components never use raw colours; they use these names, so a theme controls the whole site, public pages and admin alike.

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

## Baby Blue palette (main theme)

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
| `--dawn-1` to `--dawn-3` | `#fbe5cd`, `#f8d2c7`, `#ebdcef` | The original sunrise above the footer |

Baby Blue is a light colour, so it is used for surfaces, tags and highlights, never for text. Text and buttons use deeper blues drawn from the same hue. On study pages the page background is pure white (`#ffffff`), so long reading stays easy on the eyes.

## Warm palette

Soft cream pages with Baby Blue accents (the same accent colours as Baby Blue). Buttons stay dark. Accent text is 6.0:1 or better on every cream background.

| Name | Colour |
|---|---|
| `--canvas` / `--sidebar` | `#f4f1ec` / `#ebe5dc` |
| `--panel` / `--panel-soft` | `#ffffff` / `#f5f1eb` |
| `--card-edge` / `--line` / `--line-strong` | `#e3dbcf` / `#e9e2d8` / `#d9d0c3` |
| `--ink` / `--ink-soft` / `--muted` | `#1d1b18` / `#46413b` / `#6b645c` |
| `--accent` / `--accent-hover` | `#1d1b18` / `#3a3630` |
| `--brand` / `--brand-soft` / `--brand-deep` | `#95b9c7` / `#d9e9ef` / `#2b5a6c` |
| `--dawn-1` to `--dawn-3` | `#f8dcc0`, `#f3c9bd`, `#e3d5e6` |

## What stays the same in Baby Blue

Baby Blue is not applied to everything. These keep their original colours in every theme:

- The faint photo behind the Let’s Gather section on the home page.
- The peach, pink and lavender sunrise in the “Write to us” section (`--dawn-1` to `--dawn-3`: `#fbe5cd`, `#f8d2c7`, `#ebdcef`), and its gold message and prayer icons (`#8a5d12` on light pages, `#f1cf72` in Dark).

## The banner glow and the logo

- The glowing word “lights” on the home banner uses `--lights` and `--lights-glow`: a bright, clear blue in every theme (`#c8ecff` with a `#4fb6f0` glow).
- The dot in the Let’s Gather logo is Baby Blue (`#95b9c7`) in every theme.
- All three themes use Baby Blue accents. In Dark the accent text is a lighter blue (`#b4d0db`, 8.7:1 on the page) on soft tinted badges (`#1f3239`).

## Adding a theme

1. Add a `:root[data-theme='name']` block in `src/styles/global.css` with the colours that differ from Baby Blue.
2. Add it to the list in `src/components/ThemeSwitch.astro`, with an icon from `src/components/icons.ts`, and to the list of known themes in `src/components/PageState.astro`.
3. Check every text pair against the contrast table above, and add the theme to the theme test in `tests/e2e/site.spec.ts`.
