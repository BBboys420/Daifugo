import { palettes, type PaletteId } from '../sound.js';

export function SoundPicker({
  palette,
  onChange,
}: {
  palette: PaletteId;
  onChange: (palette: PaletteId) => void;
}) {
  return (
    <div className="sound-picker" role="group" aria-label="効果音の種類">
      {palettes.map((item) => (
        <button key={item.id} type="button" aria-pressed={palette === item.id} onClick={() => onChange(item.id)}>
          {item.label}
        </button>
      ))}
    </div>
  );
}
