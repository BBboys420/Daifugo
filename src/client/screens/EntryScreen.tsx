import { useRef, useState, type FormEvent } from 'react';
import { enterRoom } from '../api.js';
import { PlayingCard } from '../components/PlayingCard.js';
import { go } from '../route.js';

export function EntryScreen({ code, message }: { code?: string; message?: string }) {
  const [error, setError] = useState(message ?? '');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  async function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    const name = String(new FormData(event.currentTarget).get('name') ?? '');
    try {
      const result = await enterRoom(name, code);
      const next = `/room/${result.code}`;
      if (location.pathname === next) location.assign(next);
      else go(next);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '接続を確認してください。');
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="landing">
      <section>
        <p className="eyebrow">オンライン大富豪</p>
        <h1>{code ? '招待された卓に参加する' : '友だちと囲む、大富豪。'}</h1>
        <p>{code ? 'ニックネームを決めるだけでロビーに入れます。' : '招待リンクで最大4人。空席にはCPUが入ります。'}</p>
        <form className="welcome-form" onSubmit={enter}>
          <label htmlFor="nickname">ニックネーム</label>
          <div className="input-row">
            <input id="nickname" name="name" placeholder="例：みずたま" autoComplete="nickname" maxLength={32} required />
            <button className="primary" disabled={busy} data-testid="enter-room">
              {busy ? '接続中…' : code ? '入室する' : '部屋を作る'}
            </button>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </form>
        <p className="links">
          <a href="/guide">遊び方ガイド</a>
          {code && <a href="/">自分で部屋を作る</a>}
        </p>
      </section>
      <div className="card-fan" aria-hidden="true">
        <PlayingCard card="S14" />
        <PlayingCard card="H8" />
        <PlayingCard card="JK1" />
      </div>
    </main>
  );
}
