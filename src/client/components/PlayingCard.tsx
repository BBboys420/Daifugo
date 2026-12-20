import { cardLabel, cardRank, cardSuit, rankLabel, suitMarks, type Card } from '../../domain/cards.js';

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
  const label = card === 'JK1' || card === 'JK2' ? 'Joker' : `${suitMarks[suit!]}${rankLabel(cardRank(card))}`;
  const className = ['card', red ? 'red' : '', selected ? 'selected' : '', playable ? 'playable' : '', dimmed ? 'dimmed' : '']
    .filter(Boolean)
    .join(' ');
  if (!onClick) {
    return (
      <div className={className} role="img" aria-label={cardLabel(card)} data-card={card}>
        <span>{label}</span>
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
      <span>{label}</span>
    </button>
  );
}
