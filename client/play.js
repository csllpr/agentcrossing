import { marketService } from './market-service.js';
import { createLivingView } from './living-models.js';
import { createTownLifeView } from './town-life-view.js';
import { formatTime } from '../sim/day-clock.js';
import { createDaylight } from './daylight.js';
import { buildingTime } from './building-clock.js';
import * as T from 'three';
import { createModel, animateActor } from './models.js';
import { landscape, lighting, rendererFor } from './environment.js';
import { disposeTree } from './geometry.js';
import { mountFieldGuide } from './field-guide.js';
import { residentView, wateringView } from './resident-view.js';
import { mountTownMap } from './town-map.js';
import { townHorizon } from './town-horizon.js';
import { mountSettings, readSettings } from './settings.js';
import { createFirstPerson } from './first-person.js';
import { createPlayAudio } from './audio.js';
import { surfaceAt } from '../content/terrain.js';

const stylesheet = document.createElement('link');
stylesheet.rel = 'stylesheet';
stylesheet.href = '/client/play.css';
document.head.append(stylesheet);
const icon = (path) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  path +
  '</svg>';
const sun = icon(
  '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/>',
);
const moon = icon('<path d="M19.8 14.8A8.6 8.6 0 0 1 9.2 4.2 8.5 8.5 0 1 0 19.8 14.8Z"/>');
const leaf = icon('<path d="M5 19c8 1 13-4 14-14-10 1-15 5-14 14Zm0 1L15 10"/>');
const restart = icon('<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>');
const traceIcon = icon('<path d="m3 9 4 4-4 4m7 0h9"/>');
function hud(root, map, name) {
  const el = document.createElement('div');
  el.className = 'play-hud';
  el.innerHTML =
    '<div class="plaza-sign"><span class="sun">' +
    sun +
    '</span><h1></h1></div><div class="hud-actions"><button class="restart">' +
    restart +
    'Restart</button><button class="trace">' +
    traceIcon +
    'Trace</button></div><div class="activity-card"><span class="resident-icon">' +
    leaf +
    '</span><div><strong></strong><div class="activity-value"></div></div></div><div class="world-help"><span><kbd>W A S D</kbd> Move</span><span><kbd>E</kbd> Talk</span><span><kbd>R</kbd> Restart</span></div><button class="speak-prompt" hidden><kbd>E</kbd> Talk</button><section class="conversation" aria-label="Conversation" hidden><strong></strong><p></p><button>Continue <kbd>E</kbd></button></section><pre class="trace-panel" hidden></pre>';
  el.querySelector('h1').textContent = map.name;
  for (const node of el.querySelectorAll('strong')) node.textContent = name;
  root.append(el);
  return el;
}

export async function mountPlay(
  root,
  { project, map, session: world, focusId, startId, onRestart, onStart, persistent, onSaveQuit },
) {
  let preferences = readSettings();
  let townMap, settingsMenu, guide;
  if (persistent) preferences = { ...preferences, timeScale: world.clock.scale };
  const modalOpen = () =>
    Boolean(townMap?.dialog.open || settingsMenu?.dialog.open || guide?.dialog.open || guide?.saving);
  const asset = (id) => project.assets.find((a) => a.id === id);
  // Share geometry for repeated buildings and trees within this scene. Each
  // animated model and each bed keeps its own joints and wetness display.
  const staticModels = new Map();
  async function placementModel(p) {
    if (!staticModels.has(p.assetId)) {
      const first = createModel(asset(p.assetId));
      staticModels.set(p.assetId, first);
      return first;
    }
    const first = await staticModels.get(p.assetId);
    return Object.keys(first.userData).length ? createModel(asset(p.assetId)) : first.clone();
  }
  const [player, residents, props] = await Promise.all([
    createModel(asset(map.player.assetId || 'player')),
    Promise.all(world.residents.map((r) => residentView(r, project, world))),
    Promise.all(world.placements.map(placementModel)),
  ]);
  const scene = new T.Scene(),
    townCamera = new T.OrthographicCamera(-10, 10, 6, -6, 0.1, 180);
  const renderer = rendererFor(root);
  const canvas = renderer.domElement;
  const firstPerson = createFirstPerson(canvas, world, () => modalOpen() || document.hidden);
  const audio = createPlayAudio(preferences.volume);
  let camera = townCamera;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Playable ' + map.name);
  // Civic additions are rendered from the saved town by townView, including on Continue.
  const baseMap = project.maps.find((record) => record.id === map.id);
  const updateLandscape = landscape(scene, baseMap, project.assets);
  const surface = (p) => surfaceAt(map, p.x, p.z);
  const sunLight = lighting(scene);
  scene.add(sunLight.target);
  const largeMap = Math.max(map.width, map.depth) > 40;
  if (largeMap && map.terrain) scene.fog = new T.Fog('#c6e6e4', 20, 49);
  const fixed = new Map();
  world.placements.forEach((p, i) => {
    const model = props[i];
    model.position.set(p.x, surface(p).height, p.z);
    model.rotation.y = T.MathUtils.degToRad(p.rotation);
    model.userData.setWet?.(p.wet);
    scene.add(model);
    fixed.set(p.id, model);
  });
  const playerWater = await wateringView(world.player, player, project, world);
  scene.add(player, playerWater.drops);
  for (const view of residents) scene.add(view.model, view.drops);
  const livingView = createLivingView(world);
  livingView.bindFirstPerson?.(firstPerson.camera);
  scene.add(livingView.group);
  livingView.bindActor(world.player, player);
  for (const view of residents) livingView.bindActor(view.state, view.model);
  let mounted = true;
  const offResident = world.onResident?.(async (state) => {
    const view = await residentView(state, project, world);
    if (mounted) {
      residents.push(view);
      livingView.bindActor(state, view.model);
      scene.add(view.model, view.drops);
    } else {
      disposeTree(view.model);
      disposeTree(view.drops);
    }
  });
  const updateMarket = marketService(scene, world);
  const focus =
    world.placements.find((p) => p.id === focusId) ||
    map.terrain?.features.find((f) => f.id === focusId) ||
    world.residents.find((r) => r.id === focusId);
  const horizon = townHorizon(scene, fixed, [player, ...residents.map((v) => v.model)], map);
  const daylight = createDaylight(scene, sunLight);
  const updateBuildings = buildingTime(scene);
  const townView = createTownLifeView(scene, world, { player, residents, fixed });
  const forward = new T.Vector3(0, 0, -1);
  // Backstage can ask to inspect a placement on the other side of town.
  // Show that framing first, then resume the preferred lens on movement.
  let focusOverview = Boolean(focus && preferences.view === 'first-person');
  const centralStart = !startId || startId === map.testStarts?.[0]?.id;
  const initialX = world.player.x,
    initialZ = world.player.z;
  // Open the island framing the plaza and first crossing. As the player
  // explores, the framing offset fades and the camera tracks their elevation.
  const startHeight = surface(world.player).height;
  const aimHeight = largeMap && centralStart ? 2.1 : map.terrain ? 1.6 : 0.82;
  const target = new T.Vector3(
    focus ? focus.x : largeMap ? initialX + (centralStart ? 2 : 0) : map.terrain ? 1.1 : -0.55,
    aimHeight + (focus ? surface(focus).height : startHeight),
    focus ? focus.z : largeMap ? initialZ - (centralStart ? 4 : 2.6) : map.terrain ? -1.7 : -0.5,
  );
  const startTarget = target.clone(),
    desired = target.clone(),
    offset = map.terrain ? new T.Vector3(0, 8.6, 18.7) : new T.Vector3(0, 12.7, 21.6);
  const aim = () => {
    const atEyeLevel = camera === firstPerson.camera;
    const centre = atEyeLevel ? world.player : target;
    if (largeMap) {
      sunLight.target.position.set(Math.round(centre.x), 0, Math.round(centre.z));
    }
    const lightOffset = daylight.update(
      world.clock.minutes,
      atEyeLevel,
      world.player.location?.startsWith('room:'),
    );
    sunLight.position.copy(sunLight.target.position).add(lightOffset);
    updateBuildings(world.clock.minutes, daylight.nightAmount);
    if (atEyeLevel) firstPerson.update();
    else {
      camera.position.copy(target).add(offset);
      camera.lookAt(target);
    }
    camera.getWorldDirection(forward);
    horizon.update(centre, world.player, preferences.curve, atEyeLevel);
  };
  let width, height;
  function resize() {
    const rect = root.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    renderer.setSize(width, height, false);
    const aspect = width / height;
    const span = map.terrain ? Math.max(12.45, 21.9 / aspect) : Math.max(8.9, 16 / aspect);
    townCamera.left = (-span * aspect) / 2;
    townCamera.right = -townCamera.left;
    townCamera.top = span / 2;
    townCamera.bottom = -span / 2;
    townCamera.updateProjectionMatrix();
    firstPerson.resize(aspect);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  resize();
  const ui = hud(root, map, residents[0]?.character.name || ''),
    q = (s) => ui.querySelector(s);
  const bubble = q('.speak-prompt'),
    chat = q('.conversation'),
    activity = q('.activity-card'),
    value = q('.activity-value'),
    panel = q('.trace-panel');
  const sign = q('.plaza-sign');
  const skyIcon = q('.sun');
  const signText = document.createElement('div');
  const meta = document.createElement('div');
  meta.className = 'plaza-meta';
  const timeLabel = document.createElement('time');
  timeLabel.title = 'Town time';
  const locationLabel = document.createElement('small');
  meta.append(timeLabel);
  if (map.terrain) meta.append(locationLabel);
  signText.append(q('.plaza-sign h1'), meta);
  sign.append(signText);
  const areaNames = new Map(map.terrain?.features.map((f) => [f.id, f.name]));
  let inspectingFeature = focus && areaNames.has(focus.id);
  const bed = residents[0]?.bed;
  if (!residents.length) activity.hidden = true;
  const keys = new Set(),
    events = new AbortController();
  const listen = (obj, type, fn) => obj.addEventListener(type, fn, { signal: events.signal });
  function clearInput() {
    keys.clear();
    firstPerson.cancelDrag();
  }
  const help = q('.world-help');
  if (persistent) help.lastElementChild.innerHTML = '<kbd>F</kbd> Notebook';
  const townHelp = help.innerHTML;
  function applyPreferences(next, changedKey) {
    if (changedKey === 'timeOfDay' || changedKey === 'defaults' || (!persistent && changedKey === 'initial'))
      world.clock.setTime(next.timeOfDay);
    world.clock.setScale(next.timeScale);
    if (next.view !== preferences.view) focusOverview = false;
    const atEyeLevel = next.view === 'first-person' && !focusOverview;
    preferences = next;
    player.visible = !atEyeLevel;
    firstPerson.setActive(atEyeLevel);
    camera = atEyeLevel ? firstPerson.camera : townCamera;
    if (renderer.getPixelRatio() !== next.renderScale) renderer.setPixelRatio(next.renderScale);
    renderer.shadowMap.enabled = next.shadows;
    sunLight.castShadow = next.shadows;
    audio.setVolume(next.volume);
    ui.classList.toggle('at-eye-level', atEyeLevel);
    const helpMarkup = atEyeLevel
      ? '<span><kbd>W A S D</kbd> Move</span><span><kbd>Drag / arrows</kbd> Look</span><span><kbd>E</kbd> Talk</span>'
      : focusOverview
        ? '<span><kbd>W A S D</kbd> Return to first person</span>'
        : townHelp;
    if (help.innerHTML !== helpMarkup) help.innerHTML = helpMarkup;
    aim();
  }
  function leaveFocusOverview() {
    if (focusOverview) {
      focusOverview = false;
      applyPreferences(preferences);
    }
  }
  townMap =
    largeMap || map.testStarts?.length
      ? mountTownMap(root, ui, project, map, world, onStart, clearInput)
      : null;
  settingsMenu = mountSettings(root, ui, preferences, {
    onChange: applyPreferences,
    getTimeOfDay: () => world.clock.minutes,
    onOpen: () => {
      clearInput();
      leaveFocusOverview();
    },
    onTestSound: () => audio.preview(),
  });
  guide = mountFieldGuide(root, ui, world, project, clearInput, onSaveQuit, (target) => {
    const base = world.player.location === 'outdoors' ? surface(target).height : world.player.y;
    firstPerson.frameTarget(target, base + (target.kind === 'balloon' ? 1.9 : 0.75));
  });
  if (persistent) q('.restart').hidden = true;
  applyPreferences(preferences, 'initial');
  listen(root, 'pointerdown', (e) => {
    if (e.isTrusted) audio.unlock();
  });
  const speak = () => {
    if (world.conversationResident) world.advanceDialogue();
    else world.talk();
  };
  listen(window, 'keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.isTrusted) audio.unlock();
    if (settingsMenu.dialog.open || guide.saving) return;
    if (guide.dialog.open) {
      if (!e.repeat && e.code === 'KeyF' && !e.target.closest('input,select,textarea')) guide.dialog.close();
      return;
    }
    if (!townMap?.dialog.open && !e.repeat && e.code === 'KeyF') {
      e.preventDefault();
      guide.show();
      return;
    }
    if (townMap?.dialog.open) {
      if (!e.repeat && e.code === 'KeyM') townMap.dialog.close();
      return;
    }
    if (!e.repeat && e.code === 'KeyM' && townMap) {
      e.preventDefault();
      townMap.show();
      return;
    }
    if (
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'].includes(e.code)
    ) {
      e.preventDefault();
      leaveFocusOverview();
      keys.add(e.code);
      return;
    }
    if (e.repeat) return;
    if (e.code === 'KeyX') {
      e.preventDefault();
      guide.useNearby();
      return;
    }
    if (e.code === 'KeyE' || (e.code === 'Space' && !e.target.closest?.('button,a'))) {
      e.preventDefault();
      speak();
    }
    if (!persistent && e.code === 'KeyR') {
      e.preventDefault();
      onRestart();
    }
    if (e.code === 'Escape') {
      e.preventDefault();
      if (world.conversationResident) world.dismiss();
      else settingsMenu.show();
    }
  });
  listen(window, 'keyup', (e) => keys.delete(e.code));
  listen(window, 'blur', clearInput);
  listen(document, 'visibilitychange', () => {
    clearInput();
    lastTime = undefined;
  });
  listen(q('.restart'), 'click', onRestart);
  listen(q('.trace'), 'click', () => {
    panel.hidden = !panel.hidden;
    panel.dataset.last = '';
  });
  listen(bubble, 'click', speak);
  listen(chat.querySelector('button'), 'click', () => {
    world.advanceDialogue();
    canvas.focus({ preventScroll: true });
  });
  const ray = new T.Raycaster();
  listen(canvas, 'click', (e) => {
    canvas.focus({ preventScroll: true });
    if (firstPerson.consumeDragClick() || !world.canTalk()) return;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      {
        x: ((e.clientX - rect.left) * 2) / rect.width - 1,
        y: 1 - ((e.clientY - rect.top) * 2) / rect.height,
      },
      camera,
    );
    const hit = residents.find((v) => world.canTalk(v.state.id) && ray.intersectObject(v.model, true).length);
    if (hit) world.talk(hit.state.id);
  });
  const gl = renderer.getContext(),
    info = gl.getExtension('WEBGL_debug_renderer_info');
  const intervals = [],
    graphics = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  const pos = (p) => {
    if (!p) return null;
    const { height, kind } = surface(p);
    return {
      x: p.x,
      y: p.y ?? height,
      z: p.z,
      rotation: p.rotation,
      terrain: p.location && p.location !== 'outdoors' ? p.location : kind,
    };
  };
  const snapshot = () => ({
    mapId: map.id,
    startId: startId || null,
    playerMode: world.player.mode,
    day: world.day,
    location: world.player.location,
    time: world.time,
    clockMinutes: world.clock.minutes,
    settings: { ...preferences },
    camera: {
      type: camera.type,
      x: camera.position.x,
      y: camera.position.y,
      z: camera.position.z,
      forward: forward.toArray(),
      playerVisible: player.visible,
    },
    shadows: renderer.shadowMap.enabled && sunLight.castShadow,
    mode: world.resident?.mode,
    residents: residents.map((v) => ({ id: v.state.id, mode: v.state.mode, ...pos(v.state) })),
    wet: !!bed?.wet,
    player: pos(world.player),
    resident: pos(world.resident),
    target: pos(bed),
    width: canvas.width,
    height: canvas.height,
    renderer: graphics,
    pixelRatio: renderer.getPixelRatio(),
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
  });
  canvas.__metrics = { intervals, snapshot };
  window.__playStats = canvas.__metrics;
  let lastWalkTarget, walkLabel;
  let previousLocation,
    lastTime,
    lastText = '',
    remainder = 0,
    raf;
  const tagPos = new T.Vector3(),
    input = { x: 0, z: 0 };
  const orient = (object, p, height) => {
    object.position.set(p.x, height, p.z);
    object.rotation.y = T.MathUtils.degToRad(p.rotation);
  };
  function frame(now) {
    const elapsed = lastTime === undefined ? 0 : (now - lastTime) / 1000;
    lastTime = now;
    if (elapsed > 0) {
      intervals.push(elapsed * 1000);
      if (intervals.length > 3600) intervals.shift();
    }
    const dt = modalOpen() || document.hidden ? 0 : Math.min(elapsed, 0.1);
    if (camera === firstPerson.camera) firstPerson.input(keys, dt, input);
    else {
      input.x =
        Number(keys.has('KeyD') || keys.has('ArrowRight')) -
        Number(keys.has('KeyA') || keys.has('ArrowLeft'));
      input.z =
        Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'));
    }
    remainder += dt;
    while (remainder >= 1 / 60) {
      world.step(1 / 60, input);
      remainder -= 1 / 60;
    }
    const townTime = formatTime(world.clock.minutes);
    if (timeLabel.textContent !== townTime) {
      timeLabel.textContent = timeLabel.dateTime = townTime;
      const isNight = world.clock.minutes < 360 || world.clock.minutes >= 1080;
      if (isNight !== skyIcon.classList.contains('moon')) {
        skyIcon.classList.toggle('moon', isNight);
        skyIcon.innerHTML = isNight ? moon : sun;
      }
    }
    audio.update(world, dt);
    const standing = surface(world.player);
    orient(player, world.player, world.player.y);
    updateLandscape?.(world.time);
    if (map.terrain) {
      if (world.player.moving) inspectingFeature = false;
      const showFocus = inspectingFeature && camera === townCamera;
      const name = world.player.location?.startsWith('room:')
        ? 'Cottage interior'
        : world.player.location === 'shell-cay'
          ? 'Shell Cay'
          : showFocus
            ? focus.name
            : areaNames.get(standing.featureId) || 'Island grassland';
      const elevation = showFocus ? startTarget.y - aimHeight : world.player.y;
      const label = name + ' · ' + elevation.toFixed(1) + ' m';
      if (locationLabel.textContent !== label) locationLabel.textContent = label;
    }
    animateActor(
      player,
      world.player.moving ? 'walking' : world.player.mode,
      world.time,
      world.player.progress,
    );
    playerWater.update();
    guide.update();
    for (const bed of world.placements)
      if (typeof bed.wet === 'boolean') fixed.get(bed.id)?.userData.setWet?.(bed.wet);
    const candidate = world.talkCandidate();
    let nearest,
      nearestDistance = Infinity;
    for (const view of residents) {
      view.update();
      if (view.state.location !== world.player.location) continue;
      const distance = Math.hypot(view.state.x - world.player.x, view.state.z - world.player.z);
      if (distance < nearestDistance) {
        nearest = view;
        nearestDistance = distance;
      }
    }
    const active = world.conversationResident || candidate;
    const speaker = (active && residents.find((v) => v.state === active)) || nearest;
    if (speaker) {
      const { state, bed, character } = speaker;
      const mode = state.mode,
        talking = mode === 'talking';
      activity.hidden = largeMap && !talking && nearestDistance > 13;
      let description;
      if (talking) description = 'In conversation';
      else if (mode === 'watering') description = 'Watering the flowers';
      else if (mode === 'walking') {
        if (state.actionTarget !== lastWalkTarget) {
          const destination = world.targets(state).find((t) => t.id === state.actionTarget);
          const name = destination?.name || asset(destination?.assetId)?.name || 'destination';
          walkLabel =
            state.actionTarget === bed?.id && bed?.assetId === 'flower-bed'
              ? 'Heading to the flowers'
              : 'Walking to ' + name;
          lastWalkTarget = state.actionTarget;
        }
        description = walkLabel;
      } else if (
        state.lastOutcome?.status === 'completed' &&
        !['wait', 'listen', 'walk', 'water', 'talk'].includes(state.lastOutcome.action)
      ) {
        description =
          state.lastOutcome.action === 'request' && bed?.wet
            ? 'Finished watering · Asked for an apple'
            : state.lastOutcome.reason;
      } else
        description = bed?.wet ? 'Finished watering' : mode === 'waiting' ? 'Taking a break' : 'In the plaza';
      const signature = state.id + ':' + description + ':' + (world.dialogue?.index ?? '');
      if (lastText !== signature) {
        lastText = signature;
        activity.querySelector('strong').textContent = character.name;
        chat.querySelector('strong').textContent = character.name;
        value.textContent = description;
        value.dataset.wet = String(!!bed?.wet);
        chat.hidden = !talking;
        chat.querySelector('p').textContent = world.dialogue?.text ?? '';
      }
      bubble.hidden = !candidate;
    }
    if (!speaker) {
      activity.hidden = true;
      chat.hidden = true;
      bubble.hidden = true;
    }
    const dx = world.player.x - initialX,
      dz = world.player.z - initialZ;
    if (map.terrain) {
      // Release the initial composition independently on each ground axis so
      // walking east along the road also keeps it level on screen.
      const frameX = Math.max(0, 1 - Math.abs(dx) / 12);
      const frameZ = Math.max(0, 1 - Math.abs(dz) / 12);
      desired.set(
        world.player.x + (startTarget.x - initialX) * frameX,
        standing.height + aimHeight + (startTarget.y - startHeight - aimHeight) * Math.min(frameX, frameZ),
        world.player.z + (startTarget.z - initialZ) * frameZ,
      );
    } else {
      desired.set(startTarget.x + dx * 0.66, 0.82, startTarget.z + dz * 0.66);
    }
    if (world.player.location && world.player.location !== 'outdoors')
      desired.set(world.player.x, world.player.y + 0.9, world.player.z);
    if (previousLocation !== world.player.location) target.copy(desired);
    previousLocation = world.player.location;
    target.lerp(desired, 1 - Math.exp(-dt * 3.8));
    aim();
    camera.updateMatrixWorld();
    const prompt =
      candidate && camera === firstPerson.camera ? ' Talk to ' + speaker.character.name : ' Talk';
    if (bubble.lastChild.textContent !== prompt) bubble.lastChild.textContent = prompt;
    if (!bubble.hidden && candidate && camera === townCamera) {
      tagPos.set(candidate.x, candidate.y + 2.26, candidate.z).project(camera);
      bubble.style.left = (tagPos.x * 0.5 + 0.5) * width + 'px';
      bubble.style.top = (-tagPos.y * 0.5 + 0.5) * height + 'px';
    }
    if (!panel.hidden) {
      const tail = world.trace.at(-1),
        id = tail?.kind + ':' + tail?.time + ':' + world.trace.length;
      if (panel.dataset.last !== id) {
        panel.dataset.last = id;
        panel.textContent = world.trace
          .map(
            (row) =>
              row.time.toFixed(2) +
              's ' +
              row.kind +
              '  ' +
              JSON.stringify(
                Object.fromEntries(Object.entries(row).filter(([k]) => k !== 'kind' && k !== 'time')),
              ),
          )
          .join('\n');
        panel.scrollTop = panel.scrollHeight;
      }
    }
    livingView.update(camera === firstPerson.camera);
    updateMarket();
    townView.update();
    renderer.render(livingView.underwaterScene || scene, camera);
    raf = requestAnimationFrame(frame);
  }
  frame(performance.now());
  return () => {
    mounted = false;
    offResident?.();
    cancelAnimationFrame(raf);
    events.abort();
    observer.disconnect();
    firstPerson.dispose();
    audio.dispose();
    guide.dispose();
    settingsMenu.dispose();
    daylight.dispose();
    horizon?.dispose();
    livingView.dispose();
    disposeTree(scene);
    renderer.dispose();
    renderer.forceContextLoss();
    townMap?.dialog.remove();
    ui.remove();
    canvas.remove();
    if (window.__playStats === canvas.__metrics) delete window.__playStats;
  };
}
