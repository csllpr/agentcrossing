import { appearanceFields, appearanceModel, resolveAppearance } from '../content/appearance.js';
import { esc } from './symbols.js';

export function retainCompatibleAppearance(record, asset) {
  if (!record.appearance) return;
  const fields = appearanceFields(appearanceModel(asset));
  for (const [key, value] of Object.entries(record.appearance)) {
    const field = fields.find((field) => field.key === key);
    if (!field?.options.some((option) => option.id === value)) delete record.appearance[key];
  }
  if (!Object.keys(record.appearance).length) delete record.appearance;
}

export function appearanceControls(asset, record, character) {
  const model = appearanceModel(asset);
  const defaults = resolveAppearance(model, record === asset ? undefined : asset.appearance, character?.appearance);
  const source = character ? 'Character' : record === asset ? 'Recipe' : 'Asset';
  return appearanceFields(model).map(({ key, label, options }) => {
    const inherited = options.find((option) => option.id === defaults[key]);
    const current = record.appearance?.[key] ?? '';
    const choices = [{ id: '', label: source + ' default · ' + inherited.label, color: inherited.color }, ...options];
    const selected = choices.find((option) => option.id === current);
    const swatch = selected?.color;
    return `<label class="bs-field bs-appearance-field"><span>${esc(label)}<i aria-hidden="true" ${swatch ? `style="background-color:${esc(swatch)}"` : 'hidden'}></i></span>
      <select data-appearance="${esc(key)}">${choices.map((option) =>
        `<option value="${esc(option.id)}" ${option.id === current ? 'selected' : ''} data-color="${esc(option.color)}">${esc(option.label)}</option>`
      ).join('')}</select></label>`;
  }).join('');
}
