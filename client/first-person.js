import * as T from 'three';

const EYE_HEIGHT = 1.394;
const MAX_PITCH = T.MathUtils.degToRad(75);
const KEY_YAW_SPEED = T.MathUtils.degToRad(110);
const KEY_PITCH_SPEED = T.MathUtils.degToRad(80);
const DRAG_RADIANS_PER_PIXEL = 0.004;
const DRAG_THRESHOLD = 3;

// Heading follows the authored X/Z convention: 0 faces +Z and 90° faces +X.
// The current view heading is independent of the movement-facing actor pose.
export function createFirstPerson(canvas, world, blocked) {
  const camera = new T.PerspectiveCamera(65, 1, 0.055, 180);
  camera.rotation.order = 'YXZ';
  const events = new AbortController();
  const document = canvas.ownerDocument;
  const originalCursor = canvas.style.cursor;
  const originalTouchAction = canvas.style.touchAction;
  let active = false;
  let yaw = 0;
  let pitch = 0;
  let previousLocation;
  let drag = null;
  let suppressClick = false;

  function canLook() {
    return active && !blocked() && !world.conversationResident;
  }

  function clampPitch(value) {
    return T.MathUtils.clamp(value, -MAX_PITCH, MAX_PITCH);
  }

  function update() {
    if (!active) return;
    const { player, conversationResident: speaker } = world;
    const posture = world.town?.appearance(player).seat;
    const seat = posture && world.town.targets(player).find((f) => f.id === posture.id);
    const eye = player.y + (seat ? (seat.kind === 'cot' ? 0.87 : 1.26) : EYE_HEIGHT);
    camera.position.set(seat?.x ?? player.x, eye, seat?.z ?? player.z);
    if (previousLocation !== player.location) {
      yaw = T.MathUtils.degToRad(player.rotation);
      pitch = T.MathUtils.degToRad(-5);
      previousLocation = player.location;
    }
    if (speaker) {
      const dx = speaker.x - player.x;
      const dz = speaker.z - player.z;
      yaw = T.MathUtils.degToRad(player.rotation);
      pitch = clampPitch(Math.atan2(speaker.y + 1.48 - eye, Math.max(0.1, Math.hypot(dx, dz))));
    }
    // Three cameras look along local -Z; positive camera X is screen-right.
    camera.rotation.set(pitch, yaw + Math.PI, 0, 'YXZ');
    camera.updateMatrixWorld();
  }

  function cancelDrag() {
    if (!drag) return;
    const { id, moved } = drag;
    drag = null;
    suppressClick = moved;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    canvas.style.cursor = active ? 'grab' : originalCursor;
  }

  function setActive(next) {
    if (active === next) return;
    active = next;
    cancelDrag();
    suppressClick = false;
    canvas.style.cursor = active ? 'grab' : originalCursor;
    canvas.style.touchAction = active ? 'none' : originalTouchAction;
    if (active) {
      yaw = T.MathUtils.degToRad(world.player.rotation);
      pitch = T.MathUtils.degToRad(-5);
      update();
    }
  }

  function input(keys, dt, out) {
    out.x = 0;
    out.z = 0;
    if (!canLook()) return;
    yaw += (Number(keys.has('ArrowLeft')) - Number(keys.has('ArrowRight'))) * KEY_YAW_SPEED * dt;
    pitch = clampPitch(
      pitch + (Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'))) * KEY_PITCH_SPEED * dt,
    );
    const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
    const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
    // Ground motion uses yaw alone. Simulation normalizes diagonals and resolves collision.
    out.x = forward * Math.sin(yaw) - right * Math.cos(yaw);
    out.z = forward * Math.cos(yaw) + right * Math.sin(yaw);
  }

  const listen = (object, name, fn) => object.addEventListener(name, fn, { signal: events.signal });
  listen(canvas, 'pointerdown', (event) => {
    if (!canLook() || event.button !== 0 || !event.isPrimary) return;
    suppressClick = false;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = 'grabbing';
  });
  listen(canvas, 'pointermove', (event) => {
    if (event.pointerId !== drag?.id) return;
    if (!canLook()) {
      cancelDrag();
      return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    drag.moved = true;
    drag.x = event.clientX;
    drag.y = event.clientY;
    yaw -= dx * DRAG_RADIANS_PER_PIXEL;
    pitch = clampPitch(pitch - dy * DRAG_RADIANS_PER_PIXEL);
    update();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    listen(canvas, type, (event) => {
      if (event.pointerId === drag?.id) cancelDrag();
    });
  }
  listen(document.defaultView, 'blur', cancelDrag);
  listen(document, 'visibilitychange', cancelDrag);

  return {
    camera,
    frameTarget(point, height) {
      if (!active || world.conversationResident) return;
      const dx = point.x - world.player.x,
        dz = point.z - world.player.z;
      yaw = Math.atan2(dx, dz);
      pitch = clampPitch(Math.atan2(height - world.player.y - EYE_HEIGHT, Math.max(0.3, Math.hypot(dx, dz))));
      update();
    },
    setActive,
    input,
    update,
    cancelDrag,
    get heading() {
      return T.MathUtils.radToDeg(Math.atan2(Math.sin(yaw), Math.cos(yaw)));
    },
    get pitch() {
      return T.MathUtils.radToDeg(pitch);
    },
    resize(aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
    consumeDragClick() {
      const dragged = suppressClick;
      suppressClick = false;
      return dragged;
    },
    dispose() {
      setActive(false);
      events.abort();
    },
  };
}
