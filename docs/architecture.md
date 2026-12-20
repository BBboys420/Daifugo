# 構成

- `src/domain/`: カード、合法手、特殊効果、順位。React と Socket.IO に依存しない。
- `src/orchestration/`: 対戦開始、次ゲーム、手番タイムアウト。
- `src/room/`: 部屋、席、ホスト、CPU の席埋め。
- `src/cpu/`: 席から見える情報だけで合法手を選ぶ。
- `src/protocol/`: コマンド、ビュー、エラー。
- `src/server/`: HTTP、Socket.IO、制限、ログ。
- `src/client/`: 画面ごとの React コンポーネント。

合法手の列挙は `availableMoves` だけが行う。UI、進行、CPU が同じ関数を使う。
