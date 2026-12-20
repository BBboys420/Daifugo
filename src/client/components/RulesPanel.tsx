import { useEffect } from 'react';
import {
  disabledRules,
  normalizeRules,
  presetNames,
  presetRules,
  ruleDetails,
  ruleKeys,
  type Preset,
  type Rules,
  type Settings,
} from '../../domain/rules.js';
import type { RoomAction } from '../../protocol/protocol.js';

const SAVE_KEY = 'daifugo-custom-rules';

export function RulesPanel({
  settings,
  edit,
  send,
}: {
  settings: Settings;
  edit: boolean;
  send: (action: RoomAction) => Promise<void>;
}) {
  const blocked = disabledRules(settings.rules);
  const change = (next: Settings) => void send({ type: 'settings', settings: next });

  useEffect(() => {
    if (!edit) return;
    const hash = location.hash.startsWith('#rules=') ? location.hash.slice(7) : '';
    if (!hash) return;
    try {
      const rules = JSON.parse(decodeURIComponent(escape(atob(hash)))) as Rules;
      change({ preset: 'custom', base: settings.base, rules: normalizeRules(rules) });
      history.replaceState({}, '', `${location.pathname}${location.search}`);
    } catch {
      // Ignore a broken shared rule hash and keep the current settings.
    }
  }, [edit]);

  function saveCustom() {
    localStorage.setItem(SAVE_KEY, JSON.stringify(settings));
  }
  function loadCustom() {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Settings;
    change({ preset: 'custom', base: parsed.base, rules: normalizeRules(parsed.rules) });
  }
  async function shareCustom() {
    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(settings.rules))));
    const url = `${location.origin}${location.pathname}#rules=${encoded}`;
    if (navigator.share) await navigator.share({ title: '大富豪のルール', url });
    else await navigator.clipboard.writeText(url);
  }

  return (
    <section className="panel" aria-labelledby="rules-title">
      <h2 id="rules-title">ルール設定</h2>
      {edit ? (
        <div className="segmented" aria-label="ルールの種類">
          {(Object.keys(presetNames) as Settings['preset'][]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={settings.preset === key}
              onClick={() =>
                change(
                  key === 'custom'
                    ? { preset: 'custom', base: settings.base, rules: settings.rules }
                    : { preset: key, base: key, rules: presetRules(key) },
                )
              }
            >
              {presetNames[key]}
            </button>
          ))}
        </div>
      ) : (
        <strong>{presetNames[settings.preset]}</strong>
      )}
      <p>ジョーカー {settings.rules.jokers} 枚 / 手札 13 枚</p>
      {settings.preset === 'custom' && edit && (
        <div className="custom-rules">
          <label>
            ベース設定
            <select
              aria-label="ベース設定"
              value={settings.base}
              onChange={(event) => {
                const base = event.currentTarget.value as Preset;
                change({ preset: 'custom', base, rules: presetRules(base) });
              }}
            >
              <option value="basic">基本</option>
              <option value="federation">連盟4人制ベース</option>
            </select>
          </label>
          <label>
            ジョーカー
            <select
              aria-label="ジョーカー枚数"
              value={settings.rules.jokers}
              onChange={(event) =>
                change({
                  preset: 'custom',
                  base: settings.base,
                  rules: normalizeRules({ ...settings.rules, jokers: Number(event.currentTarget.value) as 0 | 1 | 2 }),
                })
              }
            >
              <option value={0}>0</option>
              <option value={1}>1</option>
              <option value={2}>2</option>
            </select>
          </label>
          {ruleKeys.map((key) => (
            <label key={key} className={blocked[key] ? 'blocked' : ''}>
              <input
                type="checkbox"
                checked={settings.rules[key]}
                disabled={!!blocked[key]}
                onChange={(event) =>
                  change({
                    preset: 'custom',
                    base: settings.base,
                    rules: normalizeRules({ ...settings.rules, [key]: event.currentTarget.checked }),
                  })
                }
              />
              {ruleDetails[key][0]}
              {blocked[key] && <small>{blocked[key]}</small>}
            </label>
          ))}
          <div className="row">
            <button type="button" onClick={saveCustom}>
              保存
            </button>
            <button type="button" onClick={loadCustom}>
              読込
            </button>
            <button type="button" onClick={() => void shareCustom()}>
              共有
            </button>
          </div>
        </div>
      )}
      <ul className="rule-summary">
        {ruleKeys
          .filter((key) => settings.rules[key])
          .map((key) => (
            <li key={key}>{ruleDetails[key][0]}</li>
          ))}
      </ul>
    </section>
  );
}
