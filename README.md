# ⊹ CLOVER OOC ⊹

Opens the [CLOVER OOC](https://aceeenvw.github.io/clover-ooc/) prompt archive in
a fullscreen frame inside SillyTavern. Browse the site's tabs without leaving
the app.

## Install

Extensions → Install extension → paste the repository URL. Or clone into
`SillyTavern/data/<user>/extensions/`.

## Use

Open the wand menu (🪄) and pick **CLOVER OOC**.

| Control | Action |
|---|---|
| ✕ (top left) | Close |
| ↻ (below close) | Back to the site's start page |
| `Esc` | Close |
| Back button / gesture | Close |

## Behaviour

- Nothing is downloaded until the button is clicked — no preload, no prefetch.
- Closing removes the frame, releasing its memory and timers.
- Internal links stay in the frame; social links open a real browser tab.
- Site theme and language preferences persist between sessions.

The ↻ button returns to the start page rather than refreshing in place, because
browsers forbid reloading a cross-origin frame.

## Requirements

SillyTavern 1.18.0 or newer.

## Language

English and Russian, following the SillyTavern UI locale.

## License

AGPL-3.0-or-later · aceenvw
