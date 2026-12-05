import {
  DAY_MINUTES,
  DEFAULT_TIME_OF_DAY,
  DEFAULT_TIME_SCALE,
  TIME_SCALES,
  formatTime,
} from '../sim/day-clock.js';

const STORAGE_KEY = 'agent-crossing.play-settings.v1';
const lightingOptions = [
  ['cottageBounce', 'Cottage bounce lighting'],
  ['softShadows', 'Contact-hardening shadows'],
  ['ambientOcclusion', 'Ambient occlusion'],
  ['volumetricLighting', 'Volumetric lighting'],
];
const DEFAULTS = Object.freeze({
  view: 'town',
  curve: 1,
  renderScale: 1,
  shadows: true,
  planarReflections: false,
  cottageBounce: false,
  softShadows: false,
  ambientOcclusion: false,
  volumetricLighting: false,
  volume: 0.5,
  timeOfDay: DEFAULT_TIME_OF_DAY,
  timeScale: DEFAULT_TIME_SCALE,
});
const renderScales = [0.5, 0.75, 1, 1.5];
const clockSpeeds = new Map([
  [0, 'Frozen'],
  [1, '1× · Real time'],
  [60, '60× · 24 min per day'],
  [600, '600× · 2 min 24 sec per day'],
  [3600, '3600× · 24 sec per day'],
]);
const timePresets = [
  [0, 'Midnight'],
  [360, 'Dawn'],
  [720, 'Noon'],
  [1080, 'Dusk'],
];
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
    planarReflections: value?.planarReflections === true,
    cottageBounce: value?.cottageBounce === true,
    softShadows: value?.softShadows === true,
    ambientOcclusion: value?.ambientOcclusion === true,
    volumetricLighting: value?.volumetricLighting === true,
    volume: bounded(value?.volume, 1, DEFAULTS.volume),
    timeOfDay: Number.isFinite(value?.timeOfDay)
      ? Math.max(0, Math.min(DAY_MINUTES - 1, Math.round(value.timeOfDay)))
      : DEFAULTS.timeOfDay,
    timeScale: TIME_SCALES.includes(value?.timeScale) ? value.timeScale : DEFAULTS.timeScale,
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

export function mountSettings(
  root,
  ui,
  initial,
  { onChange, onOpen, onClose, onTestSound, getTimeOfDay, onDebug },
) {
  if (!document.querySelector('link[data-play-settings]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/client/settings.css';
    link.dataset.playSettings = '';
    document.head.append(link);
  }
  let values = normalizeSettings(initial);
  let displayedMinute = values.timeOfDay;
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
        <legend>Day cycle</legend>
        <div class="settings-line">
          <label for="settings-time-of-day">Time of day</label>
          <input type="time" class="settings-time" name="exactTime" aria-label="Set exact time" step="60">
        </div>
        <div class="settings-range settings-clock-range">
          <input type="range" id="settings-time-of-day" name="timeOfDay" min="0" max="${DAY_MINUTES - 1}" step="1">
        </div>
        <div class="settings-times">${timePresets.map(([minute, label]) => `<button type="button" data-minute="${minute}">${label}</button>`).join('')}</div>
        <label class="settings-line settings-speed">
          <span>Clock speed</span><select name="timeScale">
            ${TIME_SCALES.map((n) => `<option value="${n}">${clockSpeeds.get(n)}</option>`).join('')}
          </select>
        </label>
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
        <label class="settings-line settings-line-toggle">
          <span>Planar reflections</span><input type="checkbox" name="planarReflections"><span aria-hidden="true" class="settings-switch"></span>
        </label>
        ${lightingOptions.map(([key, label]) => `
          <label class="settings-line settings-line-toggle">
            <span>${label}</span><input type="checkbox" name="${key}"><span aria-hidden="true" class="settings-switch"></span>
          </label>`).join('')}
        <small class="shadow-requirement" hidden>Enable Shadows to use contact-hardening shadows and volumetric lighting.</small>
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
      <button type="button" class="settings-debug" aria-haspopup="dialog">Debug menu</button>
      <p role="status" class="settings-storage" hidden>Your browser could only save these settings for this session.</p>
    </div>
    <footer><button type="button" class="settings-restore">Restore defaults</button><button type="button" class="settings-done">Done</button></footer>`;
  root.append(dialog);
  const get = (selector) => dialog.querySelector(selector);
  const scale = get('[name="renderScale"]');
  const toggles = dialog.querySelectorAll('.settings-line-toggle input');
  const radios = dialog.querySelectorAll('[name="view"]');
  const ranges = dialog.querySelectorAll('[name="curve"], [name="volume"]');
  const clock = get('[name="timeOfDay"]');
  const exactTime = get('[name="exactTime"]');
  const speed = get('[name="timeScale"]');
  const presets = dialog.querySelectorAll('[data-minute]');

  function syncClock() {
    const time = formatTime(displayedMinute);
    clock.value = displayedMinute;
    clock.setAttribute('aria-valuetext', time);
    if (exactTime.value !== time) exactTime.value = time;
    for (const preset of presets)
      preset.setAttribute('aria-pressed', String(Number(preset.dataset.minute) === displayedMinute));
  }

  function syncControls() {
    syncClock();
    speed.value = String(values.timeScale);
    scale.value = String(values.renderScale);
    for (const toggle of toggles) {
      toggle.checked = values[toggle.name];
      if (toggle.name === 'softShadows' || toggle.name === 'volumetricLighting') toggle.disabled = !values.shadows;
    }
    get('.shadow-requirement').hidden = values.shadows;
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

  function apply(next, changedKey) {
    values = normalizeSettings(next);
    if (changedKey === 'timeOfDay' || changedKey === 'defaults') displayedMinute = values.timeOfDay;
    syncControls();
    get('.settings-storage').hidden = saveSettings(values);
    onChange({ ...values }, changedKey);
  }
  const setTime = (minute) => apply({ ...values, timeOfDay: minute }, 'timeOfDay');
  clock.oninput = () => setTime(clock.valueAsNumber);
  exactTime.oninput = () => {
    if (Number.isFinite(exactTime.valueAsNumber)) setTime(exactTime.valueAsNumber / 60000);
  };
  exactTime.onblur = syncClock;
  for (const preset of presets) preset.onclick = () => setTime(Number(preset.dataset.minute));
  speed.onchange = () => apply({ ...values, timeScale: Number(speed.value) }, 'timeScale');
  for (const range of ranges) {
    range.oninput = () => apply({ ...values, [range.name]: Number(range.value) / 100 }, range.name);
  }
  for (const radio of radios) radio.onchange = () => apply({ ...values, view: radio.value }, 'view');
  scale.onchange = () => apply({ ...values, renderScale: Number(scale.value) }, 'renderScale');
  for (const toggle of toggles)
    toggle.onchange = () => apply({ ...values, [toggle.name]: toggle.checked }, toggle.name);
  get('.settings-debug').onclick = () => {
    dialog.close();
    onDebug();
  };
  get('.settings-test').onclick = () => onTestSound?.();
  get('.settings-restore').onclick = () => apply(DEFAULTS, 'defaults');
  get('.settings-close').onclick = get('.settings-done').onclick = () => dialog.close();
  dialog.onclose = () => onClose?.();
  function show() {
    if (dialog.open) return;
    onOpen?.();
    const live = getTimeOfDay?.();
    displayedMinute = Number.isFinite(live)
      ? Math.min(DAY_MINUTES - 1, Math.max(0, Math.floor(live)))
      : values.timeOfDay;
    syncClock();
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
