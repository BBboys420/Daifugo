import { titles } from '../../domain/types.js';
import type { RoomAction, RoomView } from '../../protocol/protocol.js';

const reasonText = { valid: '上がり', last: '最終残存', foul: '反則上がり', downfall: '都落ち' };

export function ResultsScreen({ view, send }: { view: RoomView; send: (action: RoomAction) => Promise<void> }) {
  const host = view.you === view.host;
  return (
    <main className="results">
      <h1>対戦結果</h1>
      <ol>
        {view.results?.map((item) => (
          <li key={item.seat}>
            <strong>
              {item.rank}位 {titles[item.rank - 1]}
            </strong>
            <span>{view.seats.find((seat) => seat.seat === item.seat)?.name}</span>
            <span>{reasonText[item.reason]}</span>
          </li>
        ))}
      </ol>
      <section className="panel">
        <h2>セット成績</h2>
        <ul>
          {view.seats.map((seat) => (
            <li key={seat.seat}>
              {seat.name}: {view.stats.wins[seat.seat]}勝 / {view.stats.games}戦
            </li>
          ))}
        </ul>
        <h2>振り返り</h2>
        <p>このゲームの出札 {view.plays.length} 手。革命 {view.revolution ? 'あり' : 'なし'}。</p>
      </section>
      {host ? (
        <div className="row">
          {view.gameNumber < 4 && (
            <button className="primary" type="button" data-testid="next-game" onClick={() => void send({ type: 'next' })}>
              次のゲームへ
            </button>
          )}
          <button type="button" data-testid="new-set" onClick={() => void send({ type: 'newSet' })}>
            新しいセット
          </button>
        </div>
      ) : (
        <p>ホストの選択を待っています。</p>
      )}
    </main>
  );
}
