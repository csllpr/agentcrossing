import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createFirstPerson } from '../client/first-person.js';

function fixture() {
  const canvas = new EventTarget();
  const document = new EventTarget();
  document.defaultView = new EventTarget();
  canvas.ownerDocument = document;
  canvas.style = { cursor: 'default', touchAction: 'auto' };
  const pointers = new Set();
  canvas.setPointerCapture = (id) => pointers.add(id);
  canvas.hasPointerCapture = (id) => pointers.has(id);
  canvas.releasePointerCapture = (id) => pointers.delete(id);
  const world = { player: { x: -1, y: 1.2, z: 2, rotation: 90 } };
  const state = { blocked: false };
  const view = createFirstPerson(canvas, world, () => state.blocked);
  view.setActive(true);
  const pointer = (type, x, y) =>
    canvas.dispatchEvent(
      Object.assign(new Event(type), {
        pointerId: 1,
        button: 0,
        isPrimary: true,
        clientX: x,
        clientY: y,
      }),
    );
  return { canvas, world, view, state, pointer };
}

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, 'Expected ' + actual + ' ≈ ' + expected);
}

test('first-person movement follows look yaw while the camera tracks terrain and ignores strafe-facing pose', () => {
  const { world, view } = fixture();
  const move = {};
  assert.ok(view.camera.isPerspectiveCamera);
  view.resize(1.5);
  near(view.camera.aspect, 1.5);
  view.input(new Set(['KeyW']), 1 / 60, move);
  near(move.x, 1);
  near(move.z, 0);
  view.input(new Set(['KeyD']), 1 / 60, move);
  near(move.x, 0);
  near(move.z, 1);
  world.player.rotation = 0;
  world.player.y += 1.5;
  view.update();
  near(view.heading, 90);
  near(view.camera.position.y, 2.7 + 1.394);
  view.input(new Set(['ArrowLeft', 'KeyW']), 90 / 110, move);
  near(move.x, 0);
  near(move.z, -1);
  view.update();
  assert.ok(view.camera.getWorldDirection(new Vector3()).z < -0.99);
  view.dispose();
});

test('drag-look suppresses only drag clicks and clears capture on pause or mode exit', () => {
  const { canvas, view, state, pointer } = fixture();
  pointer('pointerdown', 4, 5);
  pointer('pointermove', 5, 5);
  pointer('pointerup', 5, 5);
  assert.equal(view.consumeDragClick(), false);
  pointer('pointerdown', 10, 10);
  pointer('pointermove', 30, 30);
  assert.ok(view.heading < 90);
  assert.ok(view.pitch < -5);
  const heading = view.heading;
  state.blocked = true;
  pointer('pointermove', 40, 40);
  assert.equal(canvas.hasPointerCapture(1), false);
  near(view.heading, heading);
  assert.equal(view.consumeDragClick(), true);
  assert.equal(view.consumeDragClick(), false);
  state.blocked = false;
  pointer('pointerdown', 15, 15);
  view.dispose();
  assert.equal(canvas.hasPointerCapture(1), false);
  assert.equal(canvas.style.cursor, 'default');
  assert.equal(canvas.style.touchAction, 'auto');
});

test('conversation faces the speaker and pitch clamps without affecting walking speed', () => {
  const { world, view } = fixture();
  const move = {};
  view.input(new Set(['ArrowUp', 'KeyW']), 2, move);
  near(view.pitch, 75);
  near(Math.hypot(move.x, move.z), 1);
  world.player.rotation = -90;
  world.conversationResident = { x: -2, y: 1.2, z: 2 };
  view.update();
  near(view.heading, -90);
  view.input(new Set(['ArrowRight', 'KeyS']), 1, move);
  assert.deepEqual(move, { x: 0, z: 0 });
  near(view.heading, -90);
  view.dispose();
});
