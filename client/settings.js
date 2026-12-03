const STORAGE_KEY = 'agent-crossing.play-settings.v1';
const DEFAULTS = Object.freeze({
  view: 'town',
  curve: 1,
  renderScale: 1,
  shadows: true,
  volume: 0.5,
});
const renderScales = [0.5, 0.75, 1, 1.5];
let sessionFallback;

function bounded(value, maximum, fallback) {
  return Number.isFinite(value) ? Math.round(Math.min(maximum, Math.max(0, value)) * 100) / 100 : fallback;
}

export function normalizeSettings(value) {
  return {
    view: value?.view === 'first-person' ? 'first-person' : DEFAULTS.view,
    curve: bounded(value?.curve, 2, DEFAULTS.curve),
    renderScale: renderScales.includes(value?.renderScale) ? value.renderScale : DEFAULTS.renderScale,
    shadows: typeof value?.shadows === 'boolean' ? value.shadows : DEFAULTS.shadows,
    volume: bounded(value?.volume, 1, DEFAULTS.volume),
  };
}

export function readSettings() {
  if (sessionFallback) return { ...sessionFallback };
  try {
    return normalizeSettings(JSON.parse(globalThis.localStorage.getItem(STORAGE_KEY)));
  } catch {
    return { ...DEFAULTS };
  }
}

function saveSettings(values) {
  try {
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
    sessionFallback = undefined;
    return true;
  } catch {
    sessionFallback = { ...values };
    return false;
  }
}

const gear =
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="m10 3-.6 2.2-1.5.9-2.3-.6-2 3.4 1.7 1.6v2.1l-1.7 1.6 2 3.5 2.3-.6 1.5.9.6 2.2h4l.6-2.2 1.5-.9 2.3.6 2-3.5-1.7-1.6v-2.1L20.4 9l-2-3.5-2.3.6-1.5-.9L14 3z"/><circle cx="12" cy="11.6" r="3"/></svg>';

export function mountSettings(root, ui, initial, { onChange, onOpen, onClose, onTestSound }) {
  if (!document.querySelector('link[data-play-settings]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/client/settings.css';
    link.dataset.playSettings = '';
    document.head.append(link);
  }
  let values = normalizeSettings(initial);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'settings-button';
  button.setAttribute('aria-label', 'Settings');
  button.setAttribute('aria-haspopup', 'dialog');
  button.innerHTML = gear + '<span>Settings</span>';
  ui.querySelector('.hud-actions').append(button);

  const dialog = document.createElement('dialog');
  dialog.className = 'play-settings';
  dialog.setAttribute('aria-labelledby', 'play-settings-title');
  dialog.innerHTML = `
    <header class="settings-head">
      <h2 id="play-settings-title">Settings</h2>
      <button type="button" class="settings-close" aria-label="Close settings">×</button>
    </header>
    <div class="settings-body">
      <fieldset>
        <legend>Camera</legend>
        <div class="settings-views">
          <label><input type="radio" name="view" value="town"><span>Town view</span></label>
          <label><input type="radio" name="view" value="first-person"><span>First person</span></label>
        </div>
      </fieldset>
      <fieldset>
        <legend>Graphics</legend>
        <label class="settings-line">
          <span>Render scale</span>
          <select name="renderScale" aria-label="Render scale">
            ${renderScales.map((n) => '<option value="' + n + '">' + n * 100 + '%</option>').join('')}
          </select>
        </label>
        <label class="settings-line settings-line-toggle">
          <span>Shadows</span><input type="checkbox" name="shadows"><span aria-hidden="true" class="settings-switch"></span>
        </label>
        <div class="settings-range">
          <label for="settings-curve">World curve</label>
          <output for="settings-curve" aria-hidden="true"></output>
          <input type="range" id="settings-curve" name="curve" min="0" max="200" step="1">
          <div class="settings-scale"><span>0% · Flat</span><span>100%</span><span>200%</span></div>
        </div>
      </fieldset>
      <fieldset>
        <legend>Sound</legend>
        <div class="settings-range">
          <label for="settings-volume">Master volume</label>
          <output for="settings-volume" aria-hidden="true"></output>
          <input type="range" id="settings-volume" name="volume" min="0" max="100" step="1">
        </div>
        <button type="button" class="settings-test">Test sound</button>
      </fieldset>
      <p role="status" class="settings-storage" hidden>Your browser could only save these settings for this session.</p>
    </div>
    <footer><button type="button" class="settings-restore">Restore defaults</button><button type="button" class="settings-done">Done</button></footer>`;
  root.append(dialog);
  const get = (selector) => dialog.querySelector(selector);
  const scale = get('[name="renderScale"]');
  const shadows = get('[name="shadows"]');
  const radios = dialog.querySelectorAll('[name="view"]');
  const ranges = dialog.querySelectorAll('input[type="range"]');

  function syncControls() {
    scale.value = String(values.renderScale);
    shadows.checked = values.shadows;
    for (const radio of radios) radio.checked = radio.value === values.view;
    for (const range of ranges) {
      const percent = Math.round(values[range.name] * 100);
      range.value = percent;
      const amount = percent + '%';
      get('output[for="' + range.id + '"]').value = amount;
      range.setAttribute(
        'aria-valuetext',
        percent === 0 ? (range.name === 'curve' ? 'Off' : 'Muted') : amount,
      );
      range.style.setProperty('--range-fill', (percent / Number(range.max)) * 100 + '%');
    }
  }

  function apply(next) {
    values = normalizeSettings(next);
    syncControls();
    get('.settings-storage').hidden = saveSettings(values);
    onChange({ ...values });
  }
  for (const range of ranges) {
    range.oninput = () => apply({ ...values, [range.name]: Number(range.value) / 100 });
  }
  for (const radio of radios) radio.onchange = () => apply({ ...values, view: radio.value });
  scale.onchange = () => apply({ ...values, renderScale: Number(scale.value) });
  shadows.onchange = () => apply({ ...values, shadows: shadows.checked });
  get('.settings-test').onclick = () => onTestSound?.();
  get('.settings-restore').onclick = () => apply(DEFAULTS);
  get('.settings-close').onclick = get('.settings-done').onclick = () => dialog.close();
  dialog.onclose = () => onClose?.();
  function show() {
    if (dialog.open) return;
    onOpen?.();
    dialog.showModal();
  }
  button.onclick = show;
  get('.settings-storage').hidden = !sessionFallback;
  syncControls();
  return {
    dialog,
    show,
    dispose() {
      dialog.onclose = null;
      if (dialog.open) dialog.close();
      dialog.remove();
      button.remove();
    },
  };
}
