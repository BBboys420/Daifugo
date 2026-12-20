# 通信プロトコル version 2

## HTTP

- `POST /api/rooms` `{ name }` で部屋を作る。
- `POST /api/rooms/:code/join` `{ name }` で参加する。
- 席は部屋ごとの HttpOnly Cookie `dfg_<code>` で認証する。
- `GET /api/rooms/:code/view` で自分の席の画面を取る。
- `POST /api/rooms/:code/command` `{ id, revision, action }` で操作する。
- エラーは `{ error, code }`。`invalid_name` `missing` `full` `started` `invalid_code`。

## Socket.IO

接続時に `auth.code` を送る。サーバーは席ごとの `view` を配信する。

操作は `command` `{ id, revision, action }`。ack は `{ ok: true }` または `{ ok: false, error, code }`。

同じ席で新しい接続が来ると、古い接続に `replaced` を送り切断する。切断した席は猶予時間のあと、ロビーでは空席、対戦中は CPU が引き継ぐ。

Socket.IO が使えない配信では、同じ Cookie で `view` を繰り返し取り、`command` を送る。
