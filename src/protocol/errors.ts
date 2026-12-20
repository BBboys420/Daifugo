export const errorText = {
  invalid_name: 'ニックネームを1〜16文字で入力してください。制御文字は使えません。',
  missing: '部屋が見つかりません。新しい招待リンクを確認してください。',
  invalid_code: '招待リンクの形式が正しくありません。',
  full: '部屋は満席です。',
  started: 'この部屋では対戦が始まっています。',
  rate: '少し待ってからお試しください。',
  origin: 'この接続元からは操作できません。',
  crowded: '部屋が混み合っています。',
  payload: '入力の形式またはサイズを確認してください。',
  not_host: 'ホストだけが操作できます。',
  waiting: '参加者の再接続を待っています。',
  bad_phase: '現在はこの操作を行えません。',
  stale: '対戦が進みました。最新の手番を確認してください。',
  duplicate: '操作IDが重複しています。',
  seat: 'この席には接続していません。',
  pace: '操作の間隔を空けてください。',
  illegal: '手番や選択を確認してください。',
} as const;

export type ErrorCode = keyof typeof errorText;
