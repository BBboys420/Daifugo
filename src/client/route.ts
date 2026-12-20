import { roomPattern } from '../protocol/protocol.js';

export type Route = { kind: 'home' } | { kind: 'guide' } | { kind: 'room'; code: string } | { kind: 'invalid' };

export function readRoute(pathname = location.pathname): Route {
  if (pathname === '/' || pathname === '') return { kind: 'home' };
  if (pathname === '/guide') return { kind: 'guide' };
  const match = pathname.match(/^\/room\/([^/]+)$/);
  if (!match) return { kind: 'invalid' };
  const code = match[1] ?? '';
  return roomPattern.test(code) ? { kind: 'room', code } : { kind: 'invalid' };
}

export function go(path: string) {
  history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
