import { WATER_RANGE, distance } from '../sim/spatial.js';

// A controller implements decide(observation) -> action | Promise<action>.
// The assigned bed is remembered; only the nearby player is visible.
export function observe(
  world,
  opportunity,
  r = world.residents.find((r) => r.id === opportunity.residentId) || world.resident,
) {
  const bed = world.placements.find((p) => p.id === r.targetId);
  const edge = world.targetDistance(r.id);
  const playerDistance = distance(r, world.player);
  return {
    trigger: opportunity.reason,
    self: { id: r.id, mode: r.mode, tool: r.toolAssetId },
    intention: { activity: 'water-flowers', targetId: r.targetId },
    target: bed ? { id: bed.id, wet: bed.wet, inReach: edge <= WATER_RANGE } : null,
    nearbyPlayer: playerDistance <= 3 ? { distance: Number(playerDistance.toFixed(2)) } : null,
    previousOutcome: r.lastOutcome ? { ...r.lastOutcome } : null,
  };
}

export function gardeningDecision(view) {
  if (view.self.mode === 'talking') return { type: 'listen' };
  if (view.previousOutcome?.status === 'rejected' || !view.target || view.target.wet) return { type: 'wait' };
  return { type: view.target.inReach ? 'water' : 'walk', targetId: view.target.id };
}

export function controllerFor(id) {
  if (id === 'gardening') return { decide: gardeningDecision };
  if (id === 'wait-after-talk')
    return {
      decide(observation) {
        return observation.trigger === 'dismissal' ? { type: 'wait' } : gardeningDecision(observation);
      },
    };
  throw new Error('Unknown controller ' + id);
}

export function attachResidents(world, resolveController) {
  if (!world.resident) return () => {};
  const controllers = new Map(world.residents.map((r) => [r.id, resolveController(r)]));
  let running = true;
  const off = world.onOpportunity((opportunity, r) => {
    const controller = controllers.get(r.id);
    const observation = observe(world, opportunity, r);
    world.record('observation', { residentId: r.id, token: opportunity.token, observation });
    function submit(action) {
      if (!running) return;
      world.record('proposal', { residentId: r.id, token: opportunity.token, action });
      world.propose(opportunity.token, action, r.id);
    }
    function failed(error) {
      if (!running) return;
      world.record('controller-error', {
        residentId: r.id,
        token: opportunity.token,
        message: String(error),
      });
      submit({ type: 'controller-error' });
    }
    try {
      const result = controller.decide(observation);
      if (result && typeof result.then === 'function') Promise.resolve(result).then(submit, failed);
      else submit(result);
    } catch (error) {
      failed(error);
    }
  });
  world.start();
  return () => {
    running = false;
    off();
  };
}
