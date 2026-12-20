import { useState } from 'react';
import type { Difficulty } from '../../cpu/strategy.js';
import type { RoomView, RoomAction } from '../../protocol/protocol.js';
import { RulesPanel } from '../components/RulesPanel.js';
import { StagePicker } from '../components/StagePicker.js';
import type { StageId } from '../stage.js';

export function LobbyScreen({
  view,
  send,
  stage,
  onStage,
}: {
  view: RoomView;
  send: (action: RoomAction) => Promise<void>;
  stage: StageId;
  onStage: (stage: StageId) => void;
}) {
  const host = view.you === view.host;
  const invite = `${location.origin}/room/${view.code}`;
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [copied, setCopied] = useState('');

  async function copyInvite() {
    if (navigator.share) await navigator.share({ title: '大富豪に招待', url: invite });
    else await navigator.clipboard.writeText(invite);
    setCopied('招待リンクをコピーしました。');
  }

  return (
    <main className="lobby">
      <section className="panel">
        <h1>ロビー</h1>
        <p>ステージ</p>
        <StagePicker stage={stage} onChange={onStage} />
        <p>
          部屋コード <code>{view.code}</code>
        </p>
        <button type="button" onClick={() => void copyInvite()} data-testid="copy-invite">
          招待リンクをコピー
        </button>
        {copied && <p role="status">{copied}</p>}
        <ul className="seat-list">
          {view.seats.map((seat) => (
            <li key={seat.seat}>
              <strong>{seat.name}</strong>
              <span>{seat.seat === view.host ? 'ホスト' : '参加者'}</span>
              <span>{seat.connected ? '接続中' : '切断中'}</span>
            </li>
          ))}
          {Array.from({ length: 4 - view.seats.length }).map((_, index) => (
            <li key={`empty-${index}`}>空席（開始時にCPU）</li>
          ))}
        </ul>
        {host && (
          <label>
            CPUの強さ
            <select
              aria-label="CPUの強さ"
              value={difficulty}
              onChange={(event) => setDifficulty(event.currentTarget.value as Difficulty)}
            >
              <option value="easy">やさしい</option>
              <option value="normal">ふつう</option>
              <option value="hard">つよい</option>
            </select>
          </label>
        )}
        {host ? (
          <button className="primary" type="button" data-testid="start-match" onClick={() => void send({ type: 'start', difficulty })}>
            対戦を開始
          </button>
        ) : (
          <p>ホストの開始を待っています。</p>
        )}
      </section>
      <RulesPanel settings={view.settings} edit={host} send={send} />
    </main>
  );
}
