# Phone layout

The lobby and table stay usable on a phone-width screen.

## Sub-features

- `mobile-lobby` shows the lobby without horizontal overflow.
- `mobile-table` shows the hand and action buttons without horizontal overflow.

## How to get to it (user POV)

- Open the app on a phone, create a room, and start a match.

## Driving it with Playwright

Preconditions:

- Viewport is 390 by 844.

- **Lobby.** Create a room. `document.documentElement.scrollWidth` is at most the viewport width plus 1.
- **Table.** Start the match. The same width check still holds. `手札` is visible.

## Gotchas

- The hand scrolls sideways on purpose. Page-level overflow is the failure.
