import { useEffect, useRef, useState } from 'react';

const shows: Record<string, { title: string; kind: string }> = {
  '7渡し': { title: 'リーフがカードをさらった！', kind: 'lizard' },
  '12ボンバー': { title: 'ボルトが電撃を放った！', kind: 'spark' },
  革命: { title: '革命！強さがひっくり返る', kind: 'crown' },
  階段革命: { title: '階段革命！', kind: 'crown' },
  革命返し: { title: '革命返し！', kind: 'crown' },
  '8切り': { title: '8切り！場が流れる', kind: 'slash' },
  場流し: { title: '場流し', kind: 'sweep' },
  スート縛り: { title: 'マーク縛り！', kind: 'lock' },
  数字縛り: { title: '数字縛り！', kind: 'lock' },
  激縛: { title: '激縛！', kind: 'lock' },
  '9リバース': { title: '9リバース！回りが逆になる', kind: 'crown' },
  '11バック': { title: '11バック！強さが一時逆転', kind: 'crown' },
  '10捨て': { title: '10捨て！', kind: 'slash' },
  '4止め': { title: '4止め！', kind: 'lock' },
  スペ3返し: { title: 'スペ3返し！', kind: 'slash' },
  砂嵐: { title: '砂嵐！', kind: 'sweep' },
};

function showFor(notice: string) {
  return shows[notice] ?? (notice.startsWith('12ボンバー') ? shows['12ボンバー'] : notice.startsWith('5スキップ') ? { title: notice, kind: 'sweep' } : null);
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
    const timer = window.setTimeout(() => setCurrent(null), 2400);
    return () => window.clearTimeout(timer);
  }, [current]);

  const show = current ? showFor(current) : null;
  if (!show) return null;
  return (
    <div className={`effect-show ${show.kind}`} role="status">
      <div className="effect-actor" aria-hidden="true">
        {show.kind === 'lizard' && <img src="/creatures/leaf-front.webp" alt="" />}
        {show.kind === 'spark' && <img src="/creatures/glow-front.webp" alt="" />}
        {show.kind !== 'lizard' && show.kind !== 'spark' && <span className="effect-burst" />}
      </div>
      <strong>{show.title}</strong>
    </div>
  );
}
