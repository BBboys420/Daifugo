import { ruleDetails, ruleKeys } from '../../domain/rules.js';

export function GuideScreen() {
  return (
    <main className="guide">
      <p className="eyebrow">はじめての人へ</p>
      <h1>遊び方</h1>
      <ol>
        <li>ニックネームを入れて部屋を作り、招待リンクを送ります。</li>
        <li>ロビーでルールを選び、ホストが開始します。空席はCPUが埋めます。</li>
        <li>同じ枚数でより強い札を出すか、パスします。先に手札をなくした人が上がりです。</li>
        <li>2ゲーム目以降は階級交換があります。セットは最大4ゲームです。</li>
      </ol>
      <h2>ルール一覧</h2>
      <dl>
        {ruleKeys.map((key) => (
          <div key={key}>
            <dt>{ruleDetails[key][0]}</dt>
            <dd>{ruleDetails[key][1]}</dd>
          </div>
        ))}
      </dl>
      <a className="primary" href="/">
        トップへ戻る
      </a>
    </main>
  );
}
