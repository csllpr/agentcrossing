import { readFileSync } from 'node:fs';
import { createWorld } from '../sim/world.js';
import { attachResidents, controllerFor } from '../residents/index.js';

const project = JSON.parse(readFileSync(new URL('../content/data/project.json', import.meta.url)));
const mapId = process.argv[2] || 'garden-plaza';
const world = createWorld(project, mapId, process.argv[3]);
attachResidents(world, (spawn) =>
  controllerFor(project.characters.find((c) => c.id === spawn.characterId).controllerId),
);
// Approach the nearest resident. Crossing tests can launch beside the actor.
const near = world.residents.reduce(
  (best, r) =>
    !best ||
    Math.hypot(r.x - world.player.x, r.z - world.player.z) <
      Math.hypot(best.x - world.player.x, best.z - world.player.z)
      ? r
      : best,
  null,
);
for (let i = 0; near && i < 600 && !world.canTalk(); i++)
  world.step(1 / 60, { x: near.x - world.player.x, z: near.z - world.player.z });
world.talk();
world.step(2);
world.dismiss();
world.step(40);
for (const { time, kind, ...data } of world.trace) {
  console.log(time.toFixed(2).padStart(6) + 's  ' + kind.padEnd(12) + JSON.stringify(data));
}
