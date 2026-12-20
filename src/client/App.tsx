import { useEffect, useState } from 'react';
import { useRoom } from './hooks/useRoom.js';
import { useSound } from './hooks/useSound.js';
import { go, readRoute, type Route } from './route.js';
import { EntryScreen } from './screens/EntryScreen.js';
import { MissingRoomScreen } from './screens/MissingRoomScreen.js';
import { ExchangeScreen } from './screens/ExchangeScreen.js';
import { GuideScreen } from './screens/GuideScreen.js';
import { LobbyScreen } from './screens/LobbyScreen.js';
import { ResultsScreen } from './screens/ResultsScreen.js';
import { TableScreen } from './screens/TableScreen.js';
import { readStage, saveStage, type StageId } from './stage.js';

export function App() {
  const [route, setRoute] = useState<Route>(() => readRoute());
  useEffect(() => {
    const onPop = () => setRoute(readRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const code = route.kind === 'room' ? route.code : null;
  const { view, status, error, send } = useRoom(code);
  const sound = useSound();
  const [stage, setStage] = useState<StageId>(() => readStage());
  function chooseStage(next: StageId) {
    saveStage(next);
    setStage(next);
  }

  return (
    <div className="app">
      <header className="site-header">
        <a
          className="brand"
          href="/"
          onClick={(event) => {
            event.preventDefault();
            go('/');
          }}
        >
          大富豪
        </a>
        <div className="header-actions">
          {view && <span>{status === 'connected' ? '接続中' : status === 'reconnecting' ? '再接続中' : status}</span>}
          <button
            type="button"
            aria-pressed={sound.enabled}
            onClick={() => {
              sound.unlock();
              sound.toggle();
            }}
          >
            {sound.enabled ? '効果音オン' : '効果音オフ'}
          </button>
          <a href="/guide">遊び方</a>
        </div>
      </header>
      {route.kind === 'home' && <EntryScreen />}
      {route.kind === 'guide' && <GuideScreen />}
      {route.kind === 'invalid' && <EntryScreen message="招待リンクの形式が正しくありません。" />}
      {route.kind === 'room' && status === 'join' && <EntryScreen code={route.code} />}
      {route.kind === 'room' && status === 'missing' && (
        <MissingRoomScreen message="部屋が見つかりません。新しい招待リンクを確認してください。" />
      )}
      {route.kind === 'room' && (status === 'expired' || status === 'replaced') && (
        <main className="panel">
          <p role="alert">{error || 'この席には戻れません。招待リンクから入り直してください。'}</p>
          <a href="/">トップへ</a>
        </main>
      )}
      {route.kind === 'room' && view && status !== 'replaced' && (
        <>
          {status === 'reconnecting' && <p className="banner">再接続しています。復帰後に最新の状態を表示します。</p>}
          {view.phase === 'lobby' && <LobbyScreen view={view} send={send} stage={stage} onStage={chooseStage} />}
          {view.phase === 'exchange' && <ExchangeScreen view={view} send={send} />}
          {view.phase === 'playing' && (
            <TableScreen
              view={view}
              send={send}
              error={error}
              sound={sound}
              stage={stage}
              onStage={chooseStage}
              palette={sound.palette}
              onPalette={sound.setPalette}
            />
          )}
          {view.phase === 'results' && <ResultsScreen view={view} send={send} />}
        </>
      )}
      {route.kind === 'room' && !view && (status === 'connecting' || status === 'reconnecting') && <p className="banner">接続しています…</p>}
    </div>
  );
}
