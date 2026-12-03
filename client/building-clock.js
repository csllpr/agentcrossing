import * as T from 'three';
import { Clay, group } from './geometry.js';

// Panes are batched per building and share their material across static copies.
// The frames and mullions remain lit by the sun or moon.
export function finishWindows(panes, parent) {
  const mesh = panes.finish(parent);
  mesh.material = new T.MeshLambertMaterial({
    vertexColors: true,
    emissive: '#ffba6b',
    emissiveIntensity: 0,
  });
  mesh.material.userData.windowLight = true;
}

export function addClockHands(parent, centre, angle, ink) {
  const face = group(parent, centre);
  face.rotation.y = angle;
  for (const [period, length, radius, z] of [
    [720, 0.21, 0.027, 0.13],
    [60, 0.29, 0.023, 0.14],
  ]) {
    const hand = new Clay();
    hand.stick([0, 0, z], [0, length, z], radius, ink, 0.017, 6);
    const mesh = hand.finish(face);
    // Town-horizon culling caches static bounds. Enclose the full sweep so
    // a hand remains visible at every angle without remeasuring it per tick.
    mesh.geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 0, z), length + radius);
    mesh.userData.handPeriod = period;
    mesh.rotation.z = -2 * Math.PI * (610 / period); // Backstage preview at 10:10.
  }
}

export function buildingTime(scene) {
  const windows = new Set();
  const hands = [];
  scene.traverse((object) => {
    if (object.material?.userData.windowLight) windows.add(object.material);
    if (object.userData.handPeriod) hands.push(object);
  });
  return (minutes, nightAmount) => {
    for (const material of windows) material.emissiveIntensity = nightAmount * 0.8;
    for (const hand of hands) hand.rotation.z = -2 * Math.PI * (minutes / hand.userData.handPeriod);
  };
}
