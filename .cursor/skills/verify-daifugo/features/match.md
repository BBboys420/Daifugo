# Play a match

The player selects a legal move or passes, sees the table update, and reaches results.

## Sub-features

- `match-play` plays a legal combination from the hand.
- `match-pass` passes when the field is not empty.
- `match-results` shows ranks and titles.
- `match-next` starts the next game in the set.

## How to get to it (user POV)

- Start a match from the lobby.

## Driving it with Playwright

Preconditions:

- The table is visible.

- **Play.** Read the first `[data-testid=legal-moves] [data-cards]` value. Click those `[data-card]` buttons. Click `[data-testid=play-cards]`.
- **Pass.** If no legal move is listed and `[data-testid=pass-turn]` is enabled, click it.
- **Results.** Repeat until the heading `対戦結果` appears.
- **Next.** Click `[data-testid=next-game]`. The hand or exchange screen appears.

## Gotchas

- A single playable card is not always a complete move. Use the legal-move list.
- Basic rules skip rank exchange. The next game opens on the table.
- CPU turns take a short delay. Wait for `手札` or an enabled pass button.
