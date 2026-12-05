import { appearanceFields } from '../content/appearance.js';
import { mountPreview } from './preview.js';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function mountCustomizer(body, subject, { apply, back, report }) {
  const fields = appearanceFields(subject.model);
  const draft = { ...subject.selection };
  const editor = element('form', 'style-editor');
  const preview = element('div', 'style-preview');
  preview.setAttribute('role', 'group');
  preview.setAttribute('aria-label', subject.name + ' preview');
  const loading = element('span', 'style-loading', 'Loading preview…');
  preview.append(loading);
  const options = element('div', 'style-options');
  for (const { key, label, options: choices } of fields) {
    const group = element('fieldset', 'style-field');
    group.name = key;
    group.append(element('legend', '', label));
    const choicesRow = element('div', 'style-choices');
    for (const choice of choices) {
      const option = element('label', 'style-option');
      const radio = element('input');
      radio.type = 'radio';
      radio.name = key;
      radio.value = choice.id;
      radio.checked = draft[key] === radio.value;
      radio.onchange = () => {
        draft[key] = radio.value;
        update();
      };
      const chip = element('span', 'style-chip');
      if (choice.color) {
        const swatch = element('i', 'style-swatch');
        swatch.style.backgroundColor = choice.color;
        chip.append(swatch);
      }
      chip.append(choice.label);
      option.append(radio, chip);
      choicesRow.append(option);
    }
    group.append(choicesRow);
    options.append(group);
  }
  const actions = element('div', 'style-actions');
  const restore = element('button', 'style-restore', 'Restore original look');
  restore.type = 'button';
  restore.onclick = () => {
    Object.assign(draft, subject.authoredSelection);
    for (const radio of options.querySelectorAll('input')) radio.checked = radio.value === draft[radio.name];
    update();
  };
  const cancel = element('button', 'style-cancel', 'Cancel');
  cancel.type = 'button';
  cancel.onclick = back;
  const save = element('button', 'style-apply', 'Apply changes');
  save.type = 'submit';
  actions.append(restore, cancel, save);
  editor.append(preview, options, actions);
  body.replaceChildren(editor);

  let viewer, disposed = false;
  function update() {
    const hatColors = options.querySelector('fieldset[name="hatColor"]');
    if (hatColors) hatColors.hidden = draft.headwear === 'none';
    save.disabled = fields.every(({ key }) => draft[key] === subject.selection[key]);
    restore.disabled = fields.every(({ key }) => draft[key] === subject.authoredSelection[key]);
    if (viewer) viewer.setAppearance({ ...draft }).catch(reportPreviewError);
  }
  function reportPreviewError() {
    if (!disposed) report('The model preview could not be displayed.');
  }
  update();
  mountPreview(preview, { asset: subject.asset, appearance: subject.selection, compact: true })
    .then((mounted) => {
      if (disposed) return mounted();
      viewer = mounted;
      if (!save.disabled) update();
    })
    .catch(() => {
      if (!disposed) preview.replaceChildren(element('span', 'style-loading', 'Preview unavailable'));
    });
  editor.onsubmit = (event) => {
    event.preventDefault();
    const changes = {};
    for (const { key } of fields) {
      if (draft[key] !== subject.selection[key])
        changes[key] = draft[key] === subject.authoredSelection[key] ? 'authored' : draft[key];
    }
    if (Object.keys(changes).length) apply(changes);
  };
  return () => {
    disposed = true;
    viewer?.();
  };
}
