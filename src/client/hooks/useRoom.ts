import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { Ack, ClientEvents, RoomAction, RoomView, ServerEvents } from '../../protocol/protocol.js';
import { readJson } from '../api.js';

type Status = 'connecting' | 'connected' | 'reconnecting' | 'join' | 'missing' | 'expired' | 'replaced';
type TableSocket = Socket<ServerEvents, ClientEvents>;

function requestId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function useRoom(code: string | null) {
  const [view, setView] = useState<RoomView>();
  const [status, setStatus] = useState<Status>('connecting');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const socketRef = useRef<TableSocket | null>(null);
  const pollRef = useRef(false);
  const viewRef = useRef<RoomView | undefined>(undefined);
  const sendingRef = useRef(false);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  useEffect(() => {
    if (!code) return;
    let hasJoined = false;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    pollRef.current = false;
    const socket: TableSocket = io({ auth: { code }, reconnectionDelayMax: 3000 });
    socketRef.current = socket;

    const applyView = (next: RoomView) => {
      hasJoined = true;
      setStatus('connected');
      setView((current) => (current && current.version > next.version ? current : next));
    };

    const poll = async () => {
      if (stopped || !pollRef.current) return;
      try {
        const response = await fetch(`/api/rooms/${code}/view`, { credentials: 'same-origin' });
        if (response.status === 404) {
          setView(undefined);
          setStatus('missing');
          return;
        }
        if (response.status === 401) {
          setView(undefined);
          setStatus(hasJoined ? 'expired' : 'join');
          return;
        }
        const next = await readJson<RoomView>(response);
        if (!response.ok || next.protocol !== 2) throw new Error();
        applyView(next);
      } catch {
        setStatus((current) => (current === 'connected' ? 'reconnecting' : current));
      }
      if (!stopped && pollRef.current) timer = setTimeout(poll, 800);
    };

    const startPoll = () => {
      if (pollRef.current || stopped) return;
      pollRef.current = true;
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
      void poll();
    };

    socket.on('view', applyView);
    socket.on('replaced', () => {
      setStatus('replaced');
      setError('別のタブでこの席が開かれました。');
    });
    socket.on('disconnect', (reason) => {
      if (pollRef.current) return;
      if (reason === 'io server disconnect') {
        setView(undefined);
        setStatus((current) => (current === 'replaced' ? 'replaced' : 'expired'));
      } else setStatus('reconnecting');
    });
    socket.on('connect_error', (failure) => {
      if (failure.message === 'MISSING' || failure.message === 'SEAT' || failure.message === 'INVALID') {
        setView(undefined);
        setStatus(failure.message === 'SEAT' ? (hasJoined ? 'expired' : 'join') : 'missing');
      } else if (failure.message === 'LIMIT') {
        setStatus('expired');
        setError('接続数の上限に達しました。');
      } else startPoll();
    });
    void fetch(`/api/rooms/${code}/view`, { credentials: 'same-origin' })
      .then(async (response) => {
        if (stopped || pollRef.current || hasJoined) return;
        if (response.status === 404) {
          setView(undefined);
          setStatus('missing');
          return;
        }
        if (response.status === 401) {
          setView(undefined);
          setStatus('join');
          return;
        }
        if (!response.ok) {
          startPoll();
          return;
        }
        const next = await readJson<RoomView>(response);
        if (next.protocol !== 2) {
          startPoll();
          return;
        }
        applyView(next);
      })
      .catch(() => undefined);
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (pollRef.current) {
        void poll();
        return;
      }
      if (!socket.disconnected) return;
      setStatus((current) => {
        if (current === 'replaced' || current === 'expired' || current === 'missing' || current === 'join') return current;
        socket.connect();
        return current;
      });
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [code]);

  async function send(action: RoomAction) {
    const current = viewRef.current;
    if (!current || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setError('');
    const command = { id: requestId(), revision: current.revision, action };
    try {
      if (pollRef.current && code) {
        const response = await fetch(`/api/rooms/${code}/command`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(command),
        });
        const result = await readJson<Ack & { view?: RoomView; error?: string }>(response);
        if (result.view) setView((seen) => (seen && seen.version > result.view!.version ? seen : result.view!));
        if (!result.ok && result.code !== 'stale' && result.error !== '対戦が進みました。最新の手番を確認してください。') {
          setError(result.error ?? '操作できませんでした。');
        }
        return;
      }
      const socket = socketRef.current;
      if (!socket?.connected) return;
      let result;
      try {
        result = await socket.timeout(2500).emitWithAck('command', command);
      } catch {
        if (!socket.connected) throw new Error();
        result = await socket.timeout(2500).emitWithAck('command', command);
      }
      if (!result.ok && result.code !== 'stale' && result.error !== '対戦が進みました。最新の手番を確認してください。') setError(result.error);
    } catch {
      setError('操作結果を確認できませんでした。最新の画面を確認してください。');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  return { view, status, error, sending, send };
}
