import { cardLabel, cardRank, cardSuit, isJoker, rankLabel, suitMarks, type Card } from '../../domain/cards.js';

function CardFace({ card }: { card: Card }) {
  if (isJoker(card)) {
    return (
      <>
        <span className="card-corner top">JOKER</span>
        <span className="card-pip">★</span>
        <span className="card-corner bottom">JOKER</span>
      </>
    );
  }
  const suit = cardSuit(card)!;
  const rank = rankLabel(cardRank(card));
  const mark = suitMarks[suit];
  return (
    <>
      <span className="card-corner top">
        {rank}
        <small>{mark}</small>
      </span>
      <span className="card-pip">{mark}</span>
      <span className="card-corner bottom">
        {rank}
        <small>{mark}</small>
      </span>
    </>
  );
}

export function PlayingCard({
  card,
  selected,
  playable,
  dimmed,
  onClick,
  disabled,
}: {
  card: Card;
  selected?: boolean;
  playable?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const suit = cardSuit(card);
  const red = suit === 'H' || suit === 'D' || card === 'JK2';
  const className = [
    'card',
    red ? 'red' : '',
    isJoker(card) ? 'joker' : '',
    selected ? 'selected' : '',
    playable ? 'playable' : '',
    dimmed ? 'dimmed' : '',
  ]
    .filter(Boolean)
    .join(' ');
  if (!onClick) {
    return (
      <div className={className} role="img" aria-label={cardLabel(card)} data-card={card}>
        <CardFace card={card} />
      </div>
    );
  }
  return (
    <button
      className={className}
      type="button"
      aria-pressed={!!selected}
      aria-label={cardLabel(card)}
      data-card={card}
      disabled={disabled}
      onClick={onClick}
    >
      <CardFace card={card} />
    </button>
  );
}
