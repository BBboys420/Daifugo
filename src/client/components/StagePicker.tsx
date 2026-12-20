import { stages, type StageId } from '../stage.js';

export function StagePicker({ stage, onChange }: { stage: StageId; onChange: (stage: StageId) => void }) {
  return (
    <div className="stage-picker" role="group" aria-label="ステージ">
      {stages.map((item) => (
        <button key={item.id} type="button" aria-pressed={stage === item.id} onClick={() => onChange(item.id)}>
          {item.label}
        </button>
      ))}
    </div>
  );
}
