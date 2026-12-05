import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Group } from 'three';
import { tabby, villager } from '../client/actor-models.js';
import { animateActor } from '../client/models.js';
import { disposeTree } from '../client/geometry.js';
import { resolveAppearance } from '../content/appearance.js';

for (const [file, build] of [['player', villager], ['gardener', tabby]]) {
  test(file + ' changes clothing, hair and hat on the live rig', () => {
    const recipe = JSON.parse(readFileSync(new URL('../content/models/' + file + '.json', import.meta.url)));
    const defaults = resolveAppearance(recipe.model);
    const actor = build(recipe, defaults);
    const neighbour = build(recipe, defaults);
    const { body, legs, arms, grip, setAppearance } = actor.userData;
    for (const leg of legs) assert.ok(Math.abs(new Box3().setFromObject(leg, true).min.y) < 1e-6, 'Idle foot touches the floor');
    const torso = body.children.find((o) => o.isMesh);
    const reference = neighbour.userData.body.children.find((o) => o.isMesh).geometry;
    const tool = new Group();
    grip.add(tool);
    assert.deepEqual(torso.geometry.attributes.position.array, reference.attributes.position.array);

    // Culling and watering retain live references into the actor after an edit.
    torso.geometry.computeBoundingSphere();
    const localSphere = torso.geometry.boundingSphere;
    const material = torso.material;
    for (const patch of [{ headwear: 'beanie' }, { hairStyle: 'bob' }, { topStyle: 'cardigan' }]) {
      setAppearance({ ...defaults, ...patch });
      assert.notDeepEqual(torso.geometry.attributes.position.array, reference.attributes.position.array);
      assert.equal(torso.geometry.boundingSphere, localSphere);
      assert.equal(torso.material, material);
      assert.equal(grip.parent, arms[0]);
      assert.equal(tool.parent, grip);
      animateActor(actor, 'walking', 0.5);
      assert.notEqual(legs[0].rotation.x, 0);
    }
    setAppearance({ ...defaults, topColor: 'plum' });
    assert.deepEqual(torso.geometry.attributes.position.array, reference.attributes.position.array);
    assert.notDeepEqual(torso.geometry.attributes.color.array, reference.attributes.color.array);
    const dyed = torso.geometry;
    setAppearance({ ...defaults, topColor: 'plum' });
    assert.equal(torso.geometry, dyed);
    setAppearance(defaults);
    assert.deepEqual(torso.geometry.attributes.color.array, reference.attributes.color.array);
    disposeTree(actor);
    disposeTree(neighbour);
  });
}
