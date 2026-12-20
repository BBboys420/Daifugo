# Enter and invite

A player creates a room from the top page, reads the guide, and a second player joins from the invite URL.

## Sub-features

- `entry-create` creates a room from a nickname.
- `entry-guide` opens the how-to-play page.
- `entry-invite` lets a second browser join the same lobby.
- `entry-missing` shows an error for an unknown room code.

## How to get to it (user POV)

- Open `/` and enter a nickname.
- Open `/guide`.
- Open `/room/<code>` from an invite.

## Driving it with Playwright

Preconditions:

- The app is healthy at `http://127.0.0.1:4180`.

- **Create.** Fill `ニックネーム` with `ホスト`. Click `[data-testid=enter-room]`. The heading `ロビー` appears.
- **Guide.** Open `/guide`. The heading `遊び方` appears.
- **Invite.** Open the host URL in a second context. Fill `ニックネーム` with `ゲスト`. Click `[data-testid=enter-room]`. Both pages show `ゲスト`.
- **Missing room.** Open `/room/aaaaaaaaaaaaaaaa`. An alert contains `部屋が見つかりません`.

## Gotchas

- After create or join, the app does a full navigation to `/room/<code>`. Wait for `ロビー`.
- A malformed path such as `/room/not-a-code` shows `招待リンクの形式が正しくありません` and never calls the join API.
