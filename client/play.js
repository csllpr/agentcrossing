import * as T from 'three';
import { createModel, animateActor } from './models.js';
import { landscape, lighting, rendererFor } from './environment.js';
import { disposeTree } from './geometry.js';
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

export async function mountPlay(root, { project, map, session: world, focusId, onRestart }) {
  const asset = (id) => project.assets.find((a) => a.id === id);
  const character = project.characters.find((c) => c.id === world.resident?.characterId);
  const [player, resident, tool, ...props] = await Promise.all([
    createModel(asset(map.player.assetId || 'player')),
    character ? createModel(asset(character.appearanceAssetId)) : null,
    world.resident ? createModel(asset(world.resident.toolAssetId)) : null,
    ...world.placements.map((p) => createModel(asset(p.assetId))),
  ]);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-10, 10, 6, -6, 0.1, 180);
  const renderer = rendererFor(root);
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Playable plaza');
  const updateLandscape = landscape(scene, map, project.assets);
  const surface = (p) => surfaceAt(map, p.x, p.z);
  lighting(scene);
  const fixed = new Map();
  world.placements.forEach((p, i) => {
    const model = props[i];
    model.position.set(p.x, surface(p).height, p.z);
    model.rotation.y = T.MathUtils.degToRad(p.rotation);
    model.userData.setWet?.(p.wet);
    scene.add(model);
    fixed.set(p.id, model);
  });
  scene.add(player);
  if (resident) {
    scene.add(resident);
    (resident.userData.grip || resident).add(tool);
  }
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(0.037, 7, 6),
    new T.MeshBasicMaterial({ color: '#a7e4e9' }),
    9,
  );
  drops.visible = false;
  scene.add(drops);
  const dropMatrix = new T.Matrix4(),
    tip = new T.Vector3();
  const focus =
    world.placements.find((p) => p.id === focusId) ||
    map.terrain?.features.find((f) => f.id === focusId) ||
    (focusId && world.resident?.id === focusId ? world.resident : null);
  const initialX = world.player.x,
    initialZ = world.player.z;
  // Open the island framing the plaza and first crossing. As the player
  // explores, the framing offset fades and the camera tracks their elevation.
  const startHeight = surface(world.player).height;
  const aimHeight = map.terrain ? 1.6 : 0.82;
  const target = new T.Vector3(
    focus ? focus.x : map.terrain ? 1.1 : -0.55,
    aimHeight + (focus ? surface(focus).height : startHeight),
    focus ? focus.z : map.terrain ? -1.7 : -0.5,
  );
  const startTarget = target.clone(),
    desired = target.clone(),
    offset = map.terrain ? new T.Vector3(0, 8.6, 18.7) : new T.Vector3(0, 12.7, 21.6);
  const aim = () => {
    camera.position.copy(target).add(offset);
    camera.lookAt(target);
  };
  aim();
  let width, height;
  function resize() {
    const rect = root.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    renderer.setSize(width, height, false);
    const aspect = width / height;
    const span = map.terrain ? Math.max(12.45, 21.9 / aspect) : Math.max(8.9, 16 / aspect);
    camera.left = (-span * aspect) / 2;
    camera.right = -camera.left;
    camera.top = span / 2;
    camera.bottom = -span / 2;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  resize();
  const ui = hud(root, map, character?.name || ''),
    q = (s) => ui.querySelector(s);
  const bubble = q('.speak-prompt'),
    chat = q('.conversation'),
    activity = q('.activity-card'),
    value = q('.activity-value'),
    panel = q('.trace-panel');
  const locationLabel = document.createElement('small');
  if (map.terrain) {
    const text = document.createElement('div');
    text.append(q('.plaza-sign h1'), locationLabel);
    q('.plaza-sign').append(text);
  }
  const areaNames = new Map(map.terrain?.features.map((f) => [f.id, f.name]));
  let inspectingFeature = focus && areaNames.has(focus.id);
  const bed = world.placements.find((p) => p.id === world.resident?.targetId);
  if (!resident) activity.hidden = true;
  const keys = new Set(),
    events = new AbortController();
  const listen = (obj, type, fn) => obj.addEventListener(type, fn, { signal: events.signal });
  const speak = () => {
    if (world.resident?.mode === 'talking') world.dismiss();
    else world.talk();
  };
  listen(window, 'keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'].includes(e.code)
    ) {
      e.preventDefault();
      keys.add(e.code);
      return;
    }
    if (e.repeat) return;
    if (e.code === 'KeyE' || (e.code === 'Space' && !e.target.closest?.('button,a'))) {
      e.preventDefault();
      speak();
    }
    if (e.code === 'KeyR') {
      e.preventDefault();
      onRestart();
    }
    if (e.code === 'Escape' && world.resident?.mode === 'talking') world.dismiss();
  });
  listen(window, 'keyup', (e) => keys.delete(e.code));
  listen(window, 'blur', () => keys.clear());
  listen(document, 'visibilitychange', () => keys.clear());
  listen(q('.restart'), 'click', onRestart);
  listen(q('.trace'), 'click', () => {
    panel.hidden = !panel.hidden;
    panel.dataset.last = '';
  });
  listen(bubble, 'click', speak);
  listen(chat.querySelector('button'), 'click', () => {
    world.dismiss();
    canvas.focus({ preventScroll: true });
  });
  const ray = new T.Raycaster();
  listen(canvas, 'click', (e) => {
    canvas.focus({ preventScroll: true });
    if (!resident || !world.canTalk()) return;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      {
        x: ((e.clientX - rect.left) * 2) / rect.width - 1,
        y: 1 - ((e.clientY - rect.top) * 2) / rect.height,
      },
      camera,
    );
    if (ray.intersectObject(resident, true).length) speak();
  });
  const gl = renderer.getContext(),
    info = gl.getExtension('WEBGL_debug_renderer_info');
  const intervals = [],
    graphics = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  const pos = (p) => {
    if (!p) return null;
    const { height, kind } = surface(p);
    return { x: p.x, y: height, z: p.z, rotation: p.rotation, terrain: kind };
  };
  const snapshot = () => ({
    time: world.time,
    mode: world.resident?.mode,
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
  let lastTime,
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
    input.x =
      Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
    input.z =
      Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'));
    const dt = Math.min(elapsed, 0.1);
    remainder += dt;
    while (remainder >= 1 / 60) {
      world.step(1 / 60, input);
      remainder -= 1 / 60;
    }
    const standing = surface(world.player);
    orient(player, world.player, standing.height);
    updateLandscape?.(world.time);
    if (map.terrain) {
      if (world.player.moving) inspectingFeature = false;
      const name = inspectingFeature ? focus.name : areaNames.get(standing.featureId) || 'Island grassland';
      const elevation = inspectingFeature ? startTarget.y - aimHeight : standing.height;
      const label = name + ' · ' + elevation.toFixed(1) + ' m';
      if (locationLabel.textContent !== label) locationLabel.textContent = label;
    }
    animateActor(player, world.player.moving ? 'walking' : 'idle', world.time);
    const mode = world.resident?.mode,
      talking = mode === 'talking';
    if (resident) {
      orient(resident, world.resident, surface(world.resident).height);
      animateActor(resident, mode, world.time, world.resident.progress);
      fixed.get(bed?.id)?.userData.setWet?.(bed?.wet);
      drops.visible = mode === 'watering';
      if (drops.visible) {
        tool.localToWorld(tip.set(0.6, 0.56, 0.02));
        const angle = resident.rotation.y;
        for (let i = 0; i < 9; i++) {
          const t = (world.time * 1.9 + i / 9) % 1;
          dropMatrix.makeTranslation(
            tip.x + Math.sin(angle) * t * 0.3 + Math.sin(i * 22) * 0.035,
            Math.max(resident.position.y + 0.2, tip.y - 0.92 * t * t),
            tip.z + Math.cos(angle) * t * 0.3 + Math.cos(i * 11) * 0.036,
          );
          drops.setMatrixAt(i, dropMatrix);
        }
        drops.instanceMatrix.needsUpdate = true;
        drops.frustumCulled = false;
      }
      const description = talking
        ? 'In conversation'
        : mode === 'watering'
          ? 'Watering the flowers'
          : mode === 'walking'
            ? 'Heading to the flowers'
            : bed?.wet
              ? 'Finished watering'
              : mode === 'waiting'
                ? 'Taking a break'
                : 'In the plaza';
      if (lastText !== description) {
        lastText = description;
        value.textContent = description;
        value.dataset.wet = String(!!bed?.wet);
        chat.hidden = !talking;
        chat.querySelector('p').textContent = bed?.wet
          ? 'That should keep them happy for the afternoon.'
          : "I'm just taking some water over to the flowers.";
      }
      bubble.hidden = !world.canTalk();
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
    target.lerp(desired, 1 - Math.exp(-dt * 3.8));
    aim();
    camera.updateMatrixWorld();
    if (!bubble.hidden && resident) {
      tagPos.set(world.resident.x, resident.position.y + 2.26, world.resident.z).project(camera);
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
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  frame(performance.now());
  return () => {
    cancelAnimationFrame(raf);
    events.abort();
    observer.disconnect();
    if (scene.background?.isTexture) scene.background.dispose();
    disposeTree(scene);
    renderer.dispose();
    renderer.forceContextLoss();
    ui.remove();
    canvas.remove();
    if (window.__playStats === canvas.__metrics) delete window.__playStats;
  };
}
