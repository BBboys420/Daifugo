# 運用

部屋、手札、順位は1つの Node.js プロセスのメモリにある。再起動すると進行中の対戦と招待リンクは無効になる。

切断猶予は既定90秒。6時間操作のない部屋は削除する。入室は接続元ごとに60秒で30回まで。

```sh
npm ci
npm run build
npm start
```

本番では `PUBLIC_ORIGIN` に HTTPS のオリジンを渡すと、そのオリジン以外のブラウザ Origin を拒否する。ホストが公開 URL を渡さない場合は `PUBLIC_ORIGIN` を省略できる。`GET /health` が `{"ok":true}` を返す。

構造化ログは1行1 JSON。`GET /metrics` が部屋数と接続数を返す。
