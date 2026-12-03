import { WATER_RANGE, distance } from '../sim/spatial.js';

// A controller implements decide(observation) -> action | Promise<action>.
// The assigned bed is remembered; only the nearby player is visible.
export function observe(
  world,
  opportunity,
  r = world.residents.find((r) => r.id === opportunity.residentId) || world.resident,
) {
  const bed = world.targets(r).find((p) => p.id === r.targetId);
  const edge = world.targetDistance(r.id);
  const playerDistance = r.location === world.player.location ? distance(r, world.player) : Infinity;
  return {
    trigger: opportunity.reason,
    self: { id: r.id, mode: r.mode, tool: world.living.equipped(r)?.definitionId ?? null },
    intention: r.assignment
      ? { ...r.assignment, activity: r.assignment.type === 'water' ? 'water-flowers' : r.assignment.type }
      : null,
    invitation: r.invitation ? structuredClone(r.invitation) : null,
    actions: world.actions(r.id),
    target: bed ? { id: bed.id, wet: bed.wet, inReach: edge <= WATER_RANGE } : null,
    nearbyPlayer: playerDistance <= 3 ? { distance: Number(playerDistance.toFixed(2)) } : null,
    previousOutcome: r.lastOutcome ? { ...r.lastOutcome } : null,
  };
}

export function gardeningDecision(view) {
  if (view.invitation) return view.invitation;
  if (view.trigger === 'neighbour-nearby') {
    const favour = view.actions.find((a) => a.type === 'request' && a.targetId === 'life:person-player');
    if (favour) return favour;
  }
  if (view.self.mode === 'talking') return { type: 'listen' };
  if (view.previousOutcome?.status === 'rejected' || !view.intention) return { type: 'wait' };
  const choice = view.actions.find(
    (a) => a.type === view.intention.type && a.targetId === view.intention.targetId,
  );
  if (choice) return choice;
  if (view.target && !view.target.wet && !view.target.inReach)
    return { type: 'walk', targetId: view.target.id };
  return { type: 'wait' };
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
  const controllers = new Map(world.residents.map((r) => [r.id, resolveController(r)]));
  const offResident = world.onResident((r) => controllers.set(r.id, resolveController(r)));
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
    offResident();
  };
}
