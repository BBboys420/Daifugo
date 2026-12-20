import { useEffect, useState } from 'react';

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
};

export function EffectShow({ notice, stamp }: { notice: string; stamp: number }) {
  const show = shows[notice] ?? (notice.startsWith('12ボンバー') ? shows['12ボンバー'] : null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!show) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 1600);
    return () => window.clearTimeout(timer);
  }, [notice, stamp, show]);

  if (!show || !visible) return null;
  return (
    <div className={`effect-show ${show.kind}`} role="status">
      <div className="effect-actor" aria-hidden="true">
        {show.kind === 'lizard' && (
          <svg viewBox="0 0 120 80">
            <ellipse cx="58" cy="46" rx="34" ry="18" fill="#2f9e6b" />
            <circle cx="92" cy="34" r="14" fill="#3cb371" />
            <circle cx="97" cy="31" r="3" fill="#12352a" />
            <path d="M24 48c-16 4-20 16-8 18" stroke="#1f7a52" strokeWidth="6" fill="none" />
            <rect x="70" y="18" width="16" height="22" rx="2" fill="#fff8e8" stroke="#d9c48a" />
          </svg>
        )}
        {show.kind === 'spark' && (
          <svg viewBox="0 0 120 80">
            <circle cx="60" cy="42" r="22" fill="#ffe066" />
            <path d="M42 18h10l-4 14zm36 0H88l4 14z" fill="#f4c430" />
            <circle cx="52" cy="40" r="3" fill="#3b2a08" />
            <circle cx="68" cy="40" r="3" fill="#3b2a08" />
            <path d="M18 20 34 36 22 40 40 62" stroke="#fff4a8" strokeWidth="4" fill="none" />
            <path d="M102 18 86 36 100 42 80 64" stroke="#fff4a8" strokeWidth="4" fill="none" />
          </svg>
        )}
        {show.kind !== 'lizard' && show.kind !== 'spark' && <span className="effect-burst" />}
      </div>
      <strong>{show.title}</strong>
    </div>
  );
}
