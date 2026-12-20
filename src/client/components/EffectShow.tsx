import { useEffect, useRef, useState } from 'react';

const shows: Record<string, { title: string; kind: string }> = {
  '7渡し': { title: '7渡し', kind: 'pass' },
  '12ボンバー': { title: '12ボンバー', kind: 'spark' },
  革命: { title: '革命', kind: 'crown' },
  階段革命: { title: '階段革命', kind: 'crown' },
  革命返し: { title: '革命返し', kind: 'crown' },
  '8切り': { title: '8切り', kind: 'slash' },
  場流し: { title: '場流し', kind: 'sweep' },
  スート縛り: { title: 'マーク縛り', kind: 'lock' },
  数字縛り: { title: '数字縛り', kind: 'lock' },
  激縛: { title: '激縛', kind: 'lock' },
  '9リバース': { title: '9リバース', kind: 'reverse' },
  '11バック': { title: '11バック', kind: 'reverse' },
  '10捨て': { title: '10捨て', kind: 'slash' },
  '4止め': { title: '4止め', kind: 'lock' },
  スペ3返し: { title: 'スペ3返し', kind: 'slash' },
  砂嵐: { title: '砂嵐', kind: 'sweep' },
  都落ち: { title: '都落ち', kind: 'sweep' },
  反則上がり: { title: '反則上がり', kind: 'slash' },
};

function showFor(notice: string) {
  return (
    shows[notice] ??
    (notice.startsWith('12ボンバー')
      ? { title: notice, kind: 'spark' }
      : notice.startsWith('5スキップ')
        ? { title: notice, kind: 'sweep' }
        : null)
  );
}

export function hasEffectShow(notice: string) {
  return !!showFor(notice);
}

export function EffectShow({ notice, stamp }: { notice: string; stamp: number }) {
  const [queue, setQueue] = useState<string[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const seen = useRef('');

  useEffect(() => {
    const key = `${stamp}:${notice}`;
    if (!notice || key === seen.current) return;
    seen.current = key;
    if (!showFor(notice)) return;
    setQueue((items) => (items.at(-1) === notice ? items : [...items, notice]));
  }, [notice, stamp]);

  useEffect(() => {
    if (current || queue.length === 0) return;
    const [next, ...rest] = queue;
    setCurrent(next ?? null);
    setQueue(rest);
  }, [current, queue]);

  useEffect(() => {
    if (!current) return;
    const timer = window.setTimeout(() => setCurrent(null), 2200);
    return () => window.clearTimeout(timer);
  }, [current]);

  const show = current ? showFor(current) : null;
  if (!show) return null;
  return (
    <div className={`effect-stage ${show.kind}`} role="status">
      <span className="effect-veil" aria-hidden="true" />
      <span className="effect-mark" aria-hidden="true" />
      <strong className="effect-name">{show.title}</strong>
    </div>
  );
}
