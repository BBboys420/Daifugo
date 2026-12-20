import type { Seat } from '../../domain/cards.js';

export function SeatPortrait({ seat }: { seat: Seat; name?: string }) {
  return (
    <svg className="portrait" viewBox="0 0 64 64" aria-hidden="true">
      {seat === 0 && (
        <>
          <circle cx="32" cy="32" r="32" fill="#ffb347" />
          <path d="M14 40c2-16 10-24 18-24s16 8 18 24c-6 8-30 8-36 0z" fill="#e85d04" />
          <path d="M18 22 12 8l12 10zm28 0 6-14-12 10z" fill="#e85d04" />
          <circle cx="25" cy="34" r="3" fill="#2b1a12" />
          <circle cx="39" cy="34" r="3" fill="#2b1a12" />
          <path d="M28 42h8" stroke="#2b1a12" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {seat === 1 && (
        <>
          <circle cx="32" cy="32" r="32" fill="#7dcea0" />
          <ellipse cx="32" cy="36" rx="16" ry="14" fill="#2f9e6b" />
          <path d="M18 28c-8-2-10-12-4-16 4 6 8 8 12 8" fill="#2f9e6b" />
          <circle cx="26" cy="34" r="3" fill="#12352a" />
          <circle cx="38" cy="34" r="3" fill="#12352a" />
          <path d="M46 40c8 2 12 8 8 12" stroke="#1f7a52" strokeWidth="4" fill="none" strokeLinecap="round" />
        </>
      )}
      {seat === 2 && (
        <>
          <circle cx="32" cy="32" r="32" fill="#8ec5ff" />
          <ellipse cx="32" cy="36" rx="15" ry="13" fill="#3d7dca" />
          <path d="M16 30c-8-8-4-18 4-16M48 30c8-8 4-18-4-16" fill="#5b9be0" />
          <circle cx="26" cy="34" r="3" fill="#10233d" />
          <circle cx="38" cy="34" r="3" fill="#10233d" />
          <path d="M30 42h4l-2 4z" fill="#f4c15f" />
        </>
      )}
      {seat === 3 && (
        <>
          <circle cx="32" cy="32" r="32" fill="#ffe066" />
          <ellipse cx="32" cy="36" rx="16" ry="14" fill="#f4c430" />
          <path d="M16 18h8l-2 10zm32 0h-8l2 10z" fill="#f4c430" />
          <circle cx="25" cy="34" r="3.2" fill="#3b2a08" />
          <circle cx="39" cy="34" r="3.2" fill="#3b2a08" />
          <circle cx="20" cy="40" r="3" fill="#ff8a80" />
          <circle cx="44" cy="40" r="3" fill="#ff8a80" />
        </>
      )}
    </svg>
  );
}
