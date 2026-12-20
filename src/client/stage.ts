export const stages = [
  { id: 'forest', label: '森' },
  { id: 'mountain', label: '山頂' },
  { id: 'lake', label: '湖' },
] as const;

export type StageId = (typeof stages)[number]['id'];

export function readStage(): StageId {
  const saved = localStorage.getItem('daifugo-stage');
  return stages.some((stage) => stage.id === saved) ? (saved as StageId) : 'forest';
}

export function saveStage(stage: StageId) {
  localStorage.setItem('daifugo-stage', stage);
}
