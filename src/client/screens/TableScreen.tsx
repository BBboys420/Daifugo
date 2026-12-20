import { useEffect, useMemo, useState } from 'react';
import { effectiveReverse } from '../../domain/moves.js';
import { explainSelection, unplayableText } from '../../domain/explain.js';
import { interpretSelection } from '../../domain/moves.js';
import type { Card } from '../../domain/cards.js';
import { stamps, type RoomAction, type RoomView, type Stamp } from '../../protocol/protocol.js';
import { PlayingCard } from '../components/PlayingCard.js';

const stampLabel: Record<Stamp, string> = { nice: 'ナイス', wow: 'おお', think: 'うーん', gg: 'GG' };

export function TableScreen({
  view,
  send,
  error,
}: {
  view: RoomView;
  send: (action: RoomAction) => Promise<void>;
  error: string;
}) {
  const [selected, setSelected] = useState<Card[]>([]);
  const [bombRank, setBombRank] = useState<number | null>(null);
  const choice = view.choice;
  const playableIds = useMemo(() => {
    if (choice?.type !== 'turn') return new Set<Card>();
    return new Set(choice.moves.flatMap((move) => move.cards));
  }, [choice]);

  const reason = useMemo(() => {
    if (choice?.type !== 'turn' || !selected.length) return '';
    const move = interpretSelection(view.hand, selected, view.settings.rules, {
      top: view.topMove,
      suitLock: view.suitLock,
      numberLock: view.numberLock,
      reversed: effectiveReverse(view.revolution, view.back),
    });
    if (move && choice.moves.some((candidate) => candidate.id === move.id)) return '';
    const explained = explainSelection(view.hand, selected, view.settings.rules, {
      top: view.topMove,
      suitLock: view.suitLock,
      numberLock: view.numberLock,
      reversed: effectiveReverse(view.revolution, view.back),
    });
    return explained.ok ? 'この組み合わせは今は出せません。' : unplayableText[explained.reason];
  }, [choice, selected, view]);

  useEffect(() => {
    setSelected([]);
    setBombRank(null);
  }, [view.revision, view.pending, view.turn]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'p' && choice?.type === 'turn' && choice.canPass) void send({ type: 'pass' });
      if (event.key === 'Enter' && choice?.type === 'turn') {
        const move = interpretSelection(view.hand, selected, view.settings.rules, {
          top: view.topMove,
          suitLock: view.suitLock,
          numberLock: view.numberLock,
          reversed: effectiveReverse(view.revolution, view.back),
        });
        if (move) void send({ type: 'play', move: move.id });
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choice, selected, send, view]);

  function toggle(card: Card) {
    setSelected((current) => (current.includes(card) ? current.filter((item) => item !== card) : [...current, card]));
  }

  function playSelected() {
    if (choice?.type === 'turn') {
      const move = choice.moves.find((candidate) => [...candidate.cards].sort().join() === [...selected].sort().join());
      if (move) void send({ type: 'play', move: move.id });
      return;
    }
    if (choice && choice.type !== 'bomb') {
      void send({ type: 'cards', cards: selected });
    }
  }

  const you = view.seats.find((seat) => seat.seat === view.you);

  return (
    <main className="table">
      <section className="status-bar" aria-live="polite">
        <span>{view.revolution ? '革命' : '通常'}</span>
        {view.back && <span>11バック</span>}
        {view.suitLock && <span>スート縛り</span>}
        {view.numberLock && <span>数字縛り</span>}
        <span>{view.direction === 1 ? '時計回り' : '反時計回り'}</span>
        {view.turnDeadline && <span>残り {Math.max(0, Math.ceil((view.turnDeadline - Date.now()) / 1000))} 秒</span>}
      </section>
      <section className="opponents">
        {view.seats
          .filter((seat) => seat.seat !== view.you)
          .map((seat) => (
            <article key={seat.seat} className={view.turn === seat.seat ? 'seat active' : 'seat'}>
              <strong>{seat.name}</strong>
              <span>{seat.count}枚</span>
              <span>{seat.status === 'passed' ? 'パス' : seat.status !== 'active' ? seat.status : seat.lastAction}</span>
              {!seat.connected && <span>切断中</span>}
            </article>
          ))}
      </section>
      <section className="field" aria-label="場">
        {view.field ? (
          <>
            <p>
              {view.seats.find((seat) => seat.seat === view.field?.seat)?.name} の {view.field.label}
            </p>
            <div className="played">
              {view.field.cards.map((card) => (
                <PlayingCard key={card} card={card} />
              ))}
            </div>
          </>
        ) : (
          <p>場は空です。好きな組み合わせを出せます。</p>
        )}
        {view.notices.map((notice) => (
          <p key={notice} className="notice">
            {notice}
          </p>
        ))}
      </section>
      <section className="history">
        <h2>プレイ履歴</h2>
        <ol>
          {view.plays.slice(-8).map((play, index) => (
            <li key={`${play.pile}-${index}`}>
              {view.seats.find((seat) => seat.seat === play.seat)?.name}: {play.label}
            </li>
          ))}
        </ol>
      </section>
      {choice?.type === 'bomb' ? (
        <section className="choice">
          <p>12ボンバー。数字を選んでください。</p>
          <div className="row">
            {choice.ranks.map((rank) => (
              <button key={rank} type="button" aria-pressed={bombRank === rank} onClick={() => setBombRank(rank)}>
                {rank}
              </button>
            ))}
          </div>
          <button className="primary" type="button" disabled={bombRank === null} onClick={() => bombRank && void send({ type: 'bomb', rank: bombRank as 3 })}>
            指定する
          </button>
        </section>
      ) : null}
      {choice?.type === 'four' && (
        <section className="choice">
          <p>4止めできます。</p>
          <button type="button" onClick={() => void send({ type: 'skipFour' })}>
            見送る
          </button>
        </section>
      )}
      <ul hidden data-testid="legal-moves">
        {choice?.type === 'turn' &&
          choice.moves.map((move) => (
            <li key={move.id} data-move={move.id} data-cards={move.cards.join(',')} />
          ))}
      </ul>
      <section className="hand" aria-label="手札">
        {view.hand.map((card) => (
          <PlayingCard
            key={card}
            card={card}
            selected={selected.includes(card)}
            playable={playableIds.has(card) || choice?.type === 'seven' || choice?.type === 'ten' || choice?.type === 'four'}
            dimmed={choice?.type === 'turn' && !playableIds.has(card)}
            onClick={() => toggle(card)}
          />
        ))}
      </section>
      <section className="actions">
        <button
          className="primary"
          type="button"
          data-testid="play-cards"
          disabled={!choice || (choice.type === 'turn' && !selected.length)}
          onClick={playSelected}
        >
          {choice?.type === 'seven' ? '渡す' : choice?.type === 'ten' ? '捨てる' : choice?.type === 'four' ? '4を出す' : '出す'}
        </button>
        <button type="button" data-testid="pass-turn" disabled={choice?.type !== 'turn' || !choice.canPass} onClick={() => void send({ type: 'pass' })}>
          パス
        </button>
        <span>
          {you?.name} / {view.hand.length}枚
        </span>
      </section>
      {(reason || error) && (
        <p className="error" role="alert">
          {reason || error}
        </p>
      )}
      <section className="stamps" aria-label="リアクション">
        {stamps.map((stamp) => (
          <button key={stamp} type="button" onClick={() => void send({ type: 'react', stamp })}>
            {stampLabel[stamp]}
          </button>
        ))}
        {view.reactions.slice(-3).map((reaction) => (
          <span key={`${reaction.at}-${reaction.seat}`}>
            {view.seats.find((seat) => seat.seat === reaction.seat)?.name}: {stampLabel[reaction.stamp]}
          </span>
        ))}
      </section>
      <p className="hint">キーボード: カードを選んで Enter で出す、P でパス。</p>
    </main>
  );
}
