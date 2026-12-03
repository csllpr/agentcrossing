import { readFileSync } from 'node:fs';
import { createWorld } from '../sim/world.js';
import { attachResidents, controllerFor } from '../residents/index.js';

const project = JSON.parse(readFileSync(new URL('../content/data/project.json', import.meta.url)));
const map = project.maps[0];
const world = createWorld(project, map.id);
attachResidents(world, (spawn) =>
  controllerFor(project.characters.find((c) => c.id === spawn.characterId).controllerId),
);
for (let i = 0; i < 600 && !world.canTalk(); i++)
  world.step(1 / 60, { x: world.resident.x - world.player.x, z: world.resident.z - world.player.z });
world.talk();
world.step(2);
world.dismiss();
world.step(40);
for (const { time, kind, ...data } of world.trace) {
  console.log(time.toFixed(2).padStart(6) + 's  ' + kind.padEnd(12) + JSON.stringify(data));
}
