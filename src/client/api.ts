async function readResult(response: Response): Promise<{ code?: string; error?: string }> {
  const text = await response.text();
  try {
    return JSON.parse(text) as { code?: string; error?: string };
  } catch {
    throw new Error('部屋に接続できませんでした。');
  }
}

export async function enterRoom(name: string, code?: string): Promise<{ code: string }> {
  const response = await fetch(code ? `/api/rooms/${code}/join` : '/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ name }),
  });
  const result = await readResult(response);
  if (!response.ok || !result.code) throw new Error(result.error ?? '部屋に接続できませんでした。');
  return { code: result.code };
}

export async function readJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error('部屋に接続できませんでした。');
  }
}
