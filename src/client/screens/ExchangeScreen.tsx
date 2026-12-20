import { useState } from 'react';
import type { Card } from '../../domain/cards.js';
import type { RoomAction, RoomView } from '../../protocol/protocol.js';
import { PlayingCard } from '../components/PlayingCard.js';

export function ExchangeScreen({ view, send }: { view: RoomView; send: (action: RoomAction) => Promise<void> }) {
  const choice = view.choice?.type === 'exchange' ? view.choice : null;
  const [selected, setSelected] = useState<Card[]>([]);
  return (
    <main className="exchange">
      <h1>階級交換</h1>
      {choice ? (
        <>
          <p>
            {choice.lower ? '強いカードから' : '好きなカードを'}
            {choice.count}枚選んでください。
          </p>
          <div className="hand" aria-label="手札">
            {view.hand.map((card) => (
              <PlayingCard
                key={card}
                card={card}
                selected={selected.includes(card)}
                playable={choice.cards.includes(card)}
                dimmed={!choice.cards.includes(card)}
                disabled={!choice.cards.includes(card)}
                onClick={() =>
                  setSelected((current) =>
                    current.includes(card) ? current.filter((item) => item !== card) : current.length < choice.count ? [...current, card] : current,
                  )
                }
              />
            ))}
          </div>
          <button
            className="primary"
            type="button"
            disabled={selected.length !== choice.count}
            onClick={() => void send({ type: 'cards', cards: selected })}
          >
            交換する
          </button>
        </>
      ) : (
        <p>ほかの人の選択を待っています。</p>
      )}
    </main>
  );
}
