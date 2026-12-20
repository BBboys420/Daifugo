# 大富豪

招待リンクで集まる4人用オンライン大富豪です。ニックネームだけで参加でき、空席は CPU が埋めます。

## 開発

```sh
npm ci
npm run dev
```

## ビルド

```sh
npm ci
npm run build
npm start
```

## テスト

```sh
npm test
npx playwright install chromium
npm run test:e2e
```

- [ルール](docs/rules.md)
- [構成](docs/architecture.md)
- [通信](docs/protocol.md)
- [運用](docs/operations.md)
