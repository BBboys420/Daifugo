export async function enterRoom(name: string, code?: string): Promise<{ code: string }> {
  const response = await fetch(code ? `/api/rooms/${code}/join` : '/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  const result: { code?: string; error?: string } = await response.json();
  if (!response.ok || !result.code) throw new Error(result.error ?? '部屋に接続できませんでした。');
  return { code: result.code };
}
