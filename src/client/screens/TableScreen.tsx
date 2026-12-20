import { useEffect, useMemo, useState } from 'react';
import { effectiveReverse } from '../../domain/moves.js';
import { explainSelection, unplayableText } from '../../domain/explain.js';
import { interpretSelection } from '../../domain/moves.js';
import type { Card, Seat } from '../../domain/cards.js';
import { stamps, type RoomAction, type RoomView, type SeatView, type Stamp } from '../../protocol/protocol.js';
import { PlayingCard } from '../components/PlayingCard.js';
import { EffectShow, hasEffectShow } from '../components/EffectShow.js';
import { BattleCreature } from '../components/BattleCreature.js';
import { StagePicker } from '../components/StagePicker.js';
import { SoundPicker } from '../components/SoundPicker.js';
import type { StageId } from '../stage.js';
import type { PaletteId } from '../sound.js';
import type { Seat as SeatId } from '../../domain/cards.js';

const stampLabel: Record<Stamp, string> = {
  nice: 'ナイス',
  wow: 'おお',
  think: 'うーん',
  gg: 'GG',
  hurry: '早くして！',
  poke: 'ぺしっ',
  attack: '攻撃！',
};
const statusLabel: Record<SeatView['status'], string> = {
  active: '',
  passed: 'パス',
  valid: '上がり',
  foul: '反則上がり',
  downfall: '都落ち',
};

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

function seatName(view: RoomView, seat: Seat) {
  return view.seats.find((item) => item.seat === seat)?.name ?? '';
}

export function TableScreen({
  view,
  send,
  error,
  sound,
  stage,
  onStage,
  palette,
  onPalette,
}: {
  view: RoomView;
  send: (action: RoomAction) => Promise<void>;
  error: string;
  sound: {
    playSeat: (seat: SeatId) => void;
    playPass: (seat: SeatId) => void;
    playTurn: () => void;
    playEffect: (notice: string) => void;
    playStamp: (stamp: Stamp) => void;
    unlock: () => void;
  };
  stage: StageId;
  onStage: (stage: StageId) => void;
  palette: PaletteId;
  onPalette: (palette: PaletteId) => void;
}) {
  const [selected, setSelected] = useState<Card[]>([]);
  const [aimed, setAimed] = useState<Seat | null>(null);
  const choice = view.choice;
  const now = useNow(!!view.turnDeadline || view.reactions.length > 0);
  const yourTurn = view.turn === view.you;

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
    return (
      choice.moves.find((move) => [...move.cards].sort().join() === [...selected].sort().join()) ?? null
    );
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
    function onKey(event: KeyboardEvent) {
      if (event.key === 'p' && choice?.type === 'turn' && choice.canPass) void send({ type: 'pass' });
      if (event.key === 'Enter' && selectedMove) void send({ type: 'play', move: selectedMove.id });
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choice, selectedMove, send]);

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

  const you = view.seats.find((seat) => seat.seat === view.you);
  const current = view.seats.find((seat) => seat.seat === view.turn);
  const around = [1, 2, 3].map((offset) => view.seats.find((seat) => seat.seat === ((view.you + offset) % 4)));
  const positions = ['left', 'across', 'right'] as const;
  const seconds = view.turnDeadline ? Math.max(0, Math.ceil((view.turnDeadline - now) / 1000)) : null;
  const notice = view.notices.at(-1) ?? '';
  const rules = [
    view.revolution ? '革命中・強さが逆' : '通常の強さ',
    view.back ? '11バック' : '',
    view.suitLock ? 'マーク縛り' : '',
    view.numberLock ? '数字縛り' : '',
    view.direction === 1 ? '時計回り' : '反時計回り',
  ].filter(Boolean);
  const headline = choice?.type === 'turn'
    ? 'あなたの番です'
    : choice?.type === 'seven'
      ? '7渡し：渡すカードを選んでください'
      : choice?.type === 'ten'
        ? '10捨て：捨てるカードを選んでください'
        : choice?.type === 'four'
          ? '4止め：4を出すか見送ってください'
          : choice?.type === 'bomb'
            ? '12ボンバー：数字を指定してください'
            : `${current?.name ?? '相手'} の番です`;
  const freshReactions = view.reactions.filter((reaction) => now - reaction.at < 4000);
  const heard = useMemo(() => ({ version: 0, turn: null as Seat | null, plays: 0, notice: '', reaction: 0, passed: '' }), []);
  const attack = freshReactions.filter((reaction) => reaction.stamp === 'attack' && reaction.target !== undefined).at(-1);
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
    const reaction = view.reactions.at(-1);
    if (!first && reaction && reaction.at !== heard.reaction) sound.playStamp(reaction.stamp);
    heard.reaction = reaction?.at ?? 0;
  }, [heard, sound, view]);

  return (
    <main
      className={`${yourTurn ? 'match your-turn' : 'match'} stage-${stage}`}
      onPointerDown={() => sound.unlock()}
    >
      <div className="match-tools">
        <StagePicker stage={stage} onChange={onStage} />
        <SoundPicker
          palette={palette}
          onChange={(next) => {
            sound.unlock();
            onPalette(next);
          }}
        />
      </div>
      <section className="felt-table" aria-label="対戦の場">
        <div className="match-heading">
          <strong>セット {view.setNumber}</strong>
          <span>第 {view.gameNumber} ゲーム</span>
        </div>
        {around.map((seat, index) =>
          seat ? (
            <article
              key={seat.seat}
              className={`opponent ${positions[index]}${view.turn === seat.seat ? ' acting' : ''}${attack?.seat === seat.seat ? ' lunging' : ''}${attack?.target === seat.seat ? ' hit' : ''}`}
              data-seat={seat.seat}
            >
              <div className="fighter" aria-hidden="true">
                <BattleCreature seat={seat.seat} facing="front" />
              </div>
              <div className="back-fan" aria-hidden="true">
                {Array.from({ length: Math.min(seat.count, 8) }, (_, cardIndex) => (
                  <span key={cardIndex} className="card-back" style={{ transform: `translateX(${(cardIndex - 3) * 7}px) rotate(${(cardIndex - 3) * 4}deg)` }} />
                ))}
              </div>
              <button
                type="button"
                className="nameplate seat-hit"
                data-testid={`seat-${seat.seat}`}
                onClick={() => setAimed(seat.seat)}
              >
                <div>
                  <strong>{seat.name}</strong>
                  <span>{seat.count}枚</span>
                </div>
                {seat.status === 'passed' && <em className="pass-bubble">パス</em>}
                {statusLabel[seat.status] && seat.status !== 'passed' && <small>{statusLabel[seat.status]}</small>}
                {!seat.connected && <small>切断中</small>}
                {freshReactions
                  .filter((reaction) => reaction.target === seat.seat || (!reaction.target && reaction.seat === seat.seat))
                  .slice(-1)
                  .map((reaction) => (
                    <em key={reaction.at} className="chat-bubble">
                      {reaction.stamp === 'hurry' || reaction.stamp === 'poke' || reaction.stamp === 'attack'
                        ? `${seatName(view, reaction.seat)}：${stampLabel[reaction.stamp]}`
                        : stampLabel[reaction.stamp]}
                    </em>
                  ))}
              </button>
              {aimed === seat.seat && (
                <div className="seat-actions">
                  <button
                    type="button"
                    onClick={() => {
                      setAimed(null);
                      void send({ type: 'react', stamp: 'hurry', target: seat.seat });
                    }}
                  >
                    早くして
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAimed(null);
                      void send({ type: 'react', stamp: 'poke', target: seat.seat });
                    }}
                  >
                    叩く
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAimed(null);
                      void send({ type: 'react', stamp: 'attack', target: seat.seat });
                    }}
                  >
                    攻撃
                  </button>
                </div>
              )}
            </article>
          ) : null,
        )}
        <EffectShow notice={notice} stamp={view.version} />
        <div className={`fighter self-fighter${view.turn === view.you ? ' acting' : ''}${attack?.seat === view.you ? ' lunging' : ''}${attack?.target === view.you ? ' hit' : ''}`} aria-hidden="true">
          <BattleCreature seat={view.you} facing="back" />
        </div>
        <div className="table-center" aria-live="polite">
          {notice && !hasEffectShow(notice) && (
            <p key={`${notice}-${view.version}`} className="effect-banner">
              {notice}
            </p>
          )}
          {view.field ? (
            <div key={view.field.cards.join()} className="field-play">
              <div className="played">
                {view.field.cards.map((card) => (
                  <PlayingCard key={card} card={card} />
                ))}
              </div>
              <strong>{view.field.label}</strong>
              <p>
                {seatName(view, view.field.seat)} が出しました
              </p>
            </div>
          ) : (
            <p className="empty-field">場は流れています。好きな札を出せます。</p>
          )}
        </div>
        <p className="turn-status" data-testid="turn-status">
          {headline}
          {seconds !== null && <span>残り {seconds} 秒</span>}
        </p>
      </section>

      <section className="hand-panel">
        <div className="hand-heading">
          <div className="self">
            <strong>{you?.name}</strong>
            <span>あなた · {view.hand.length}枚</span>
            {you?.status === 'passed' && <em className="pass-bubble self-bubble">パス</em>}
            {freshReactions
              .filter((reaction) => reaction.seat === view.you && !reaction.target)
              .slice(-1)
              .map((reaction) => (
                <em key={reaction.at} className="chat-bubble self-bubble">
                  {stampLabel[reaction.stamp]}
                </em>
              ))}
          </div>
          <div className="rule-chips">
            {rules.map((rule) => (
              <span key={rule} className={rule.startsWith('革命') ? 'hot' : ''}>
                {rule}
              </span>
            ))}
          </div>
        </div>

        {choice?.type === 'bomb' && (
          <section className="choice">
            <p>捨てさせる数字を選んでください。</p>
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
              4止めを見送る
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
          <p className="selection-message" role="status">
            {reason ||
              (choice?.type === 'turn' && !choice.moves.length
                ? '出せる札がありません。パスしてください。'
                : selected.length
                  ? `${selected.length}枚選択`
                  : yourTurn
                    ? '明るい札だけ選べます'
                    : '相手の番です')}
          </p>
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
            パスする
          </button>
        </section>
        {(reason || error) && (
          <p className="error" role="alert">
            {reason || error}
          </p>
        )}

        <section className="chat" aria-label="リアクション">
          <p>リアクション</p>
          <div className="stamps">
            {stamps.map((stamp) => (
              <button key={stamp} type="button" onClick={() => void send({ type: 'react', stamp })}>
                {stampLabel[stamp]}
              </button>
            ))}
          </div>
          <ol className="chat-log">
            {view.reactions.slice(-4).map((reaction) => (
              <li key={`${reaction.at}-${reaction.seat}`}>
                <strong>{seatName(view, reaction.seat)}</strong>
                <span>
                  {stampLabel[reaction.stamp]}
                  {reaction.target !== undefined ? ` → ${seatName(view, reaction.target)}` : ''}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </section>
    </main>
  );
}
