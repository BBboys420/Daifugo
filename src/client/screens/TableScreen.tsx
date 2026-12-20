import { useEffect, useMemo, useRef, useState } from 'react';
import { effectiveReverse } from '../../domain/moves.js';
import { explainSelection, unplayableText } from '../../domain/explain.js';
import { interpretSelection } from '../../domain/moves.js';
import type { Card, Seat } from '../../domain/cards.js';
import type { RoomAction, RoomView, SeatView } from '../../protocol/protocol.js';
import { PlayingCard } from '../components/PlayingCard.js';
import { EffectShow, hasEffectShow } from '../components/EffectShow.js';
import type { Seat as SeatId } from '../../domain/cards.js';

const statusLabel: Record<SeatView['status'], string> = {
  active: '',
  passed: 'パス',
  valid: '上がり',
  foul: '反則',
  downfall: '都落ち',
};

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

export function TableScreen({
  view,
  send,
  error,
  sound,
}: {
  view: RoomView;
  send: (action: RoomAction) => Promise<void>;
  error: string;
  sound: {
    playSeat: (seat: SeatId) => void;
    playPass: (seat: SeatId) => void;
    playTurn: () => void;
    playEffect: (notice: string) => void;
    unlock: () => void;
  };
}) {
  const [selected, setSelected] = useState<Card[]>([]);
  const [heldPlay, setHeldPlay] = useState<{ cards: Card[]; under?: Card[] } | null>(null);
  const holdTimer = useRef(0);
  const choice = view.choice;
  const now = useNow(!!view.turnDeadline);
  const yourTurn = view.turn === view.you;
  const mustPass = choice?.type === 'turn' && choice.canPass && choice.moves.length === 0;

  const selectable = useMemo(() => {
    const allowed = new Set<Card>();
    if (choice?.type === 'turn') {
      for (const card of view.hand) {
        if (selected.includes(card)) {
          allowed.add(card);
          continue;
        }
        const next = [...selected, card];
        if (choice.moves.some((move) => next.every((item) => move.cards.includes(item)))) allowed.add(card);
      }
    } else if (choice && 'cards' in choice) {
      for (const card of choice.cards) allowed.add(card);
    }
    return allowed;
  }, [choice, selected, view.hand]);

  const selectedMove = useMemo(() => {
    if (choice?.type !== 'turn' || !selected.length) return null;
    return choice.moves.find((move) => [...move.cards].sort().join() === [...selected].sort().join()) ?? null;
  }, [choice, selected]);

  const reason = useMemo(() => {
    if (choice?.type !== 'turn' || !selected.length || selectedMove) return '';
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
  }, [choice, selected, selectedMove, view]);

  useEffect(() => {
    setSelected([]);
  }, [view.revision, view.pending, view.turn]);

  useEffect(() => {
    if (view.field) return;
    const last = view.plays.at(-1);
    if (!last) return;
    const previous = view.plays.at(-2);
    setHeldPlay({
      cards: last.cards,
      under: previous && previous.pile === last.pile ? previous.cards : undefined,
    });
    window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => setHeldPlay(null), 1800);
  }, [view.field, view.version]);

  useEffect(() => () => window.clearTimeout(holdTimer.current), []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'p' && choice?.type === 'turn' && choice.canPass) void send({ type: 'pass' });
      if (event.key === 'Enter' && selectedMove) void send({ type: 'play', move: selectedMove.id });
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choice, selectedMove, send]);

  useEffect(() => {
    if (!mustPass) return;
    const timer = window.setTimeout(() => void send({ type: 'pass' }), 3000);
    return () => window.clearTimeout(timer);
  }, [mustPass, send, view.revision]);

  function toggle(card: Card) {
    if (!selectable.has(card) && !selected.includes(card)) return;
    setSelected((current) => (current.includes(card) ? current.filter((item) => item !== card) : [...current, card]));
  }

  function playSelected() {
    if (selectedMove) {
      void send({ type: 'play', move: selectedMove.id });
      return;
    }
    if (choice && choice.type !== 'turn' && choice.type !== 'bomb') void send({ type: 'cards', cards: selected });
  }

  const around = [1, 2, 3].map((offset) => view.seats.find((seat) => seat.seat === ((view.you + offset) % 4)));
  const positions = ['left', 'across', 'right'] as const;
  const seconds = view.turnDeadline ? Math.max(0, Math.ceil((view.turnDeadline - now) / 1000)) : null;
  const notice = view.notices.at(-1) ?? '';
  const pile = view.field ? view.plays.at(-1)?.pile : undefined;
  const under = pile === undefined ? undefined : view.plays.filter((play) => play.pile === pile).at(-2);
  const marks = [view.revolution ? '革命' : '', view.back ? '11バック' : '', view.suitLock ? '縛り' : '', view.numberLock ? '縛り' : ''].filter(
    Boolean,
  );
  const cue = mustPass
    ? `${seconds ?? 3}秒後にパス`
    : choice?.type === 'seven'
      ? '渡す札を選ぶ'
      : choice?.type === 'ten'
        ? '捨てる札を選ぶ'
        : choice?.type === 'four'
          ? '4を出すか見送る'
          : choice?.type === 'bomb'
            ? '数字を指定'
            : '';
  const you = view.seats.find((seat) => seat.seat === view.you);
  const heard = useMemo(() => ({ version: 0, turn: null as Seat | null, plays: 0, notice: '', passed: '' }), []);
  useEffect(() => {
    if (heard.version === view.version) return;
    const first = heard.version === 0;
    heard.version = view.version;
    const last = view.plays.at(-1);
    if (!first && last && view.plays.length !== heard.plays) sound.playSeat(last.seat);
    heard.plays = view.plays.length;
    const passed = view.seats
      .filter((seat) => seat.status === 'passed')
      .map((seat) => seat.seat)
      .join(',');
    if (!first && passed && passed !== heard.passed) {
      const newest = view.seats.find((seat) => seat.status === 'passed' && !heard.passed.split(',').includes(String(seat.seat)));
      if (newest) sound.playPass(newest.seat);
    }
    heard.passed = passed;
    if (!first && view.turn === view.you && heard.turn !== view.you) sound.playTurn();
    heard.turn = view.turn;
    const latest = view.notices.at(-1) ?? '';
    if (!first && latest && latest !== heard.notice) sound.playEffect(latest);
    heard.notice = latest;
  }, [heard, sound, view]);

  const opponents = around.map((seat, index) =>
    seat ? (
      <article
        key={seat.seat}
        className={`opponent zone ${positions[index]}${view.turn === seat.seat ? ' acting' : ''}`}
        data-seat={seat.seat}
        aria-current={view.turn === seat.seat ? 'true' : undefined}
      >
        <p className="seat-name">{seat.name}</p>
        <div className="back-fan" aria-hidden="true">
          {Array.from({ length: Math.min(seat.count, 8) }, (_, cardIndex) => (
            <span
              key={cardIndex}
              className="card-back"
              style={{ transform: `translateX(${(cardIndex - 3) * 7}px) rotate(${(cardIndex - 3) * 4}deg)` }}
            />
          ))}
        </div>
        <p className="seat-meta" data-testid={`seat-${seat.seat}`}>
          {seat.count}枚
          {seat.status === 'passed' && <em className="pass-bubble">パス</em>}
          {statusLabel[seat.status] && seat.status !== 'passed' && <small>{statusLabel[seat.status]}</small>}
        </p>
      </article>
    ) : null,
  );

  return (
    <main className={`${yourTurn ? 'match your-turn' : 'match'}`} onPointerDown={() => sound.unlock()}>
      <section className="table-stage" aria-label="対戦の場">
        {opponents[1]}
        <div className="table-row">
          {opponents[0]}
          <section className="felt-table" aria-label="場のカード">
            <EffectShow notice={notice} stamp={view.version} />
            {marks.length > 0 && (
              <p className="table-marks">
                {marks.map((mark) => (
                  <span key={mark}>{mark}</span>
                ))}
              </p>
            )}
            {cue && (
              <p className="table-cue" data-testid="turn-status">
                {cue}
              </p>
            )}
            <div className="table-center" aria-live="polite">
              {notice && !hasEffectShow(notice) && (
                <p key={`${notice}-${view.version}`} className="effect-name table-notice">
                  {notice}
                </p>
              )}
              {heldPlay || view.field ? (
                <div className="field-stack">
                  {(heldPlay ? heldPlay.under : under?.cards) && (
                    <div className="field-under" aria-label="直前の場のカード">
                      <div className="played">
                        {(heldPlay ? heldPlay.under : under?.cards)?.map((card) => (
                          <PlayingCard key={card} card={card} />
                        ))}
                      </div>
                    </div>
                  )}
                  <div key={(heldPlay?.cards ?? view.field?.cards ?? []).join()} className="field-play">
                    <div className="played">
                      {(heldPlay?.cards ?? view.field?.cards ?? []).map((card) => (
                        <PlayingCard key={card} card={card} />
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </section>
          {opponents[2]}
        </div>
      </section>

      <section className={`hand-panel zone${yourTurn ? ' acting' : ''}`} aria-current={yourTurn ? 'true' : undefined}>
        {you && <p className="seat-name self-name">{you.name}</p>}
        {choice?.type === 'bomb' && (
          <section className="choice">
            <div className="row">
              {choice.ranks.map((rank) => (
                <button key={rank} type="button" onClick={() => void send({ type: 'bomb', rank })}>
                  {rank}
                </button>
              ))}
            </div>
          </section>
        )}
        {choice?.type === 'four' && (
          <section className="choice">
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
          {view.hand.map((card) => {
            const canPick = selectable.has(card);
            return (
              <PlayingCard
                key={card}
                card={card}
                selected={selected.includes(card)}
                playable={canPick}
                dimmed={!canPick}
                disabled={!canPick}
                onClick={() => toggle(card)}
              />
            );
          })}
        </section>

        <section className="actions">
          <button
            className="primary"
            type="button"
            data-testid="play-cards"
            disabled={choice?.type === 'turn' ? !selectedMove : !choice || choice.type === 'bomb' || !selected.length}
            onClick={playSelected}
          >
            {choice?.type === 'seven' ? '渡す' : choice?.type === 'ten' ? '捨てる' : choice?.type === 'four' ? '4を出す' : '出す'}
          </button>
          <button
            type="button"
            data-testid="pass-turn"
            disabled={choice?.type !== 'turn' || !choice.canPass}
            onClick={() => void send({ type: 'pass' })}
          >
            パス
          </button>
        </section>
        <p className="error hand-message" role={reason || error ? 'alert' : undefined}>
          {reason || error || '\u00a0'}
        </p>
      </section>
    </main>
  );
}
