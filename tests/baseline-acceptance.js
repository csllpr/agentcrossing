// Exercise normal browser entry points on disposable projects. Each driver owns
// its browser and host, including the host restarts in the continuation suite.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const cases = [
  ['Backstage and original Play regression', 'desktop-acceptance.js'],
  ['Kit and template editing', 'desktop-kits.js'],
  ['Slot isolation and cold continuation', 'desktop-continuation.js'],
  ['Gathering, making a living and paying for orders', 'desktop-life.js'],
  ['Field collecting and diving', 'desktop-field.js'],
  ['Building, travel and settlement', 'desktop-life.js', { ONLY_CIVIC: '1' }],
  ['Neighbour invitations and saved favours', 'desktop-life.js', { ONLY_NEIGHBOURS: '1' }],
  ['Two-camera facility tour', 'desktop-life.js', { VISUAL_TOUR: '1' }],
];
for (const [label, file, options] of cases) {
  console.log('\n' + label);
  const result = spawnSync(process.execPath, ['tests/' + file], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, ONLY_CIVIC: '0', ONLY_NEIGHBOURS: '0', VISUAL_TOUR: '0', ...options },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
