import * as T from 'three';
import { Clay, group } from './geometry.js';
import { surfaceAt } from '../content/terrain.js';

function shopkeeper(parent) {
  const head = group(parent, [0, 1.27, -0.32]);
  const clay = new Clay();
  const fur = '#b8a18e',
    muzzle = '#f5e6cd',
    ink = '#423b35';
  clay.ball([0, 0.05, 0], [0.25, 0.23, 0.21], fur);
  for (const side of [-1, 1]) {
    clay.ball([side * 0.14, 0.27, -0.015], [0.077, 0.18, 0.06], fur, [0, 0, -side * 0.2]);
    clay.ball([side * 0.14, 0.29, 0.029], [0.042, 0.12, 0.027], '#d59587', [0, 0, -side * 0.2]);
    clay.ball([side * 0.094, 0.073, 0.189], [0.021, 0.032, 0.018], ink);
    clay.ball([side * 0.07, -0.014, 0.175], [0.088, 0.061, 0.054], muzzle);
  }
  clay.ball([0, 0.001, 0.22], [0.035, 0.024, 0.024], ink);
  clay.finish(head);
  clay.ball([0, 0.96, -0.32], [0.23, 0.24, 0.16], '#e8cc84');
  clay.box([0, 0.93, -0.173], [0.29, 0.32, 0.045], '#4e8079', 0.065);
  for (const side of [-1, 1]) {
    clay.stick([side * 0.18, 1.04, -0.29], [side * 0.23, 0.98, -0.115], 0.07, '#e8cc84');
    clay.ball([side * 0.23, 0.98, -0.103], [0.068, 0.065, 0.07], fur);
  }
  for (const side of [-1, 1]) {
    clay.stick([side * 0.105, 0.78, -0.32], [side * 0.105, 0.18, -0.32], 0.075, '#68817b');
    clay.ball([side * 0.105, 0.14, -0.26], [0.087, 0.07, 0.15], '#725843');
  }
  clay.finish(parent);
  return head;
}

function priceTag(parent, x, y) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const sign = new T.Mesh(
    new T.PlaneGeometry(0.51, 0.19),
    new T.MeshBasicMaterial({ map: texture, side: T.DoubleSide }),
  );
  sign.position.set(x, y, 0.43);
  parent.add(sign);
  const pen = canvas.getContext('2d');
  let previous;
  return (price, stock) => {
    const words = stock ? 'APPLE  ' + price : 'SOLD OUT';
    if (words === previous) return;
    previous = words;
    pen.fillStyle = '#335446';
    pen.fillRect(0, 0, 256, 96);
    pen.fillStyle = '#fff0c9';
    pen.font = 'bold 36px sans-serif';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillText(words, 128, 48);
    texture.needsUpdate = true;
  };
}

export function marketService(scene, world) {
  const shop = world.living.state.sites.find((s) => s.kind === 'shop');
  if (!shop) return () => {};
  const root = group(scene, [shop.x, surfaceAt(world.map, shop.x, shop.z).height, shop.z]);
  const stall = world.placements.find((p) => p.id === shop.placementId);
  root.rotation.y = T.MathUtils.degToRad(stall?.rotation ?? 0);
  const head = shopkeeper(root);
  const clay = new Clay();
  const x = stall?.id ? 1.13 : 0.45;
  const y = stall?.id ? 1.17 : 0.81;
  clay.box([x, y + 0.04, 0.22], [0.29, 0.08, 0.19], '#7a6754', 0.04);
  clay.box([x, y + 0.16, 0.19], [0.26, 0.18, 0.061], '#4d756e', 0.07, [-0.2, 0, 0]);
  clay.box([x, y + 0.168, 0.226], [0.18, 0.085, 0.012], '#c6d6af', 0.035, [-0.2, 0, 0]);
  clay.finish(root);
  const parcel = group(root, [-x, y + 0.18, 0.1]);
  clay.box([0, 0, 0], [0.33, 0.25, 0.29], '#bf8f57', 0.045);
  clay.box([0, 0, 0], [0.055, 0.254, 0.295], '#eece8a', 0.01);
  clay.box([0, 0.128, 0], [0.333, 0.014, 0.047], '#eece8a');
  clay.finish(parcel);
  const tag = priceTag(root, x, y - 0.18);
  const update = () => {
    const state = world.living.state;
    root.visible = world.player.location === 'outdoors';
    parcel.visible = state.orders.some((order) => world.time >= order.due);
    head.rotation.z = 0.035 * Math.sin(world.time * 1.5);
    tag(state.items.apple.price, state.stock.apple);
  };
  update();
  return update;
}
