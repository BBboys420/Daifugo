# Lobby and rules

The host sees seats, copies the invite, changes rules, picks CPU strength, and starts.

## Sub-features

- `lobby-seats` lists the host and empty seats.
- `lobby-invite` copies or shares the invite link.
- `lobby-rules` shows the basic preset and lets the host switch presets.
- `lobby-start` fills empty seats with CPU and opens the table.

## How to get to it (user POV)

- Create a room and land in the lobby.

## Driving it with Playwright

Preconditions:

- A host is in the lobby.

- **Invite.** Click `[data-testid=copy-invite]`. A status says the link was copied, or the share sheet opens.
- **Rules.** Click `連盟4人制ベース`. The summary includes `階段`.
- **Start.** Choose CPU strength. Click `[data-testid=start-match]`. The region `手札` appears.

## Gotchas

- Only the host can change rules or start.
- Start waits if a seated human is disconnected.
