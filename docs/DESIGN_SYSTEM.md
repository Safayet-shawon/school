# Design system: Meridian

**Idea.** The launch client's emblem is a red sun with rays. Meridian turns that into the school day: rays spread from the current moment, and a sun moves along the line of periods. The violet panel is the one expressive element on a screen. Everything around it stays quiet so people can read and act.

See every component at `/en/dev/components` while demo tools are on.

## Tokens

They live in `frontend/src/design-system/tokens.css`, in two layers:

1. **Brand** (`--brand-primary`, `-signature`, `-secondary`, `-sun`): the only values an institution changes.
2. **Semantic** (`primary`, `surface`, `ink-secondary`, `line` and so on): the only values components use. Tailwind's default palette is switched off, so an off-system colour does not compile to anything.

| Use                       | Token                          | Value                           |
| ------------------------- | ------------------------------ | ------------------------------- |
| Main action, selection    | `primary`                      | `#1262C7`                       |
| School day panel, sign-in | `signature`                    | `#311D62`                       |
| The current moment        | `sun`                          | `#D81828`                       |
| Page, card, inset         | `canvas`, `surface`, `sunken`  | `#F4F7FC`, `#FFFFFF`, `#EAF1FC` |
| Text                      | `ink`, `ink-secondary`         | `#14243B`, `#465773`            |
| Status                    | `success`, `warning`, `danger` | `#137C50`, `#94530C`, `#B42332` |

Two values were added to the proposed palette. `ink-muted` (`#5C6B84`) is for small supporting text, and `line-strong` (`#7F8EA8`) is for input borders, because the proposed border colour is too faint for WCAG's 3:1 rule on controls. Charts have four colours of their own, checked for colour-blind separation.

Status is never shown by colour alone; it always has words.

## Type

Manrope for Latin and Noto Sans Bengali for Bangla, both self-hosted by the build. Bangla pages use Manrope for their few Latin words as well, so no third font has to load. Bangla gets taller lines, because its marks sit above and below the letters.

| Role      | Size |
| --------- | ---- |
| `display` | 40px |
| `figure`  | 30px |
| `title`   | 26px |
| `heading` | 19px |
| `lead`    | 17px |
| `body`    | 15px |
| `label`   | 14px |
| `caption` | 13px |

Use sentence case. Numbers that line up use tabular figures.

## Numbers and dates

Use `useFormat`: day before month, a 12-hour clock, and Bengali digits in Bangla. Codes such as room numbers go through `useDigits`. IDs people type, such as `ADM-1001`, stay in Latin characters.

## Shape and space

Spacing follows a 4px grid. Corners are 10px on controls, 16px on cards and 20px on panels. Cards have a hairline border; only floating layers have a real shadow.

## Motion

120ms for feedback, 200ms for small changes, 320ms for things that enter. One easing curve. Only opacity and transform move, apart from expanding sections. Nothing loops except loading indicators. With reduced motion on, transitions are effectively removed.

## Accessibility rules

- Target: WCAG 2.2 AA
- Touch targets are at least 44px high on phones
- Every icon-only button has a name, and a visible label is always part of the spoken name
- Errors say what to do, sit beside the field, and are announced
- The chart works by keyboard and can be shown as a table
- Dialogs trap focus and return it when closed

## Emblem

The emblem is shown at its original proportions and in its original colours. The only change to the supplied file is that the black background was made transparent. The original banner is kept in `docs/brand`.

## Adding a component

Build it from semantic tokens, use a Radix primitive where behaviour is complex, add it to the showcase, and check it in both languages at 360px.
