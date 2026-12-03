// Short, locally synthesized samples share one scene-owned master volume.
import { surfaceAt } from '../content/terrain.js';

function sample(context, duration, generate) {
  const rate = context.sampleRate;
  const result = context.createBuffer(1, Math.ceil(rate * duration), rate);
  const data = result.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = generate(i / rate);
  return result;
}

function footstep(context, wood) {
  let low = 0;
  return sample(context, 0.14, (t) => {
    low += 0.12 * (Math.random() * 2 - 1 - low);
    const attack = Math.min(1, t / 0.004);
    const thud = Math.sin(2 * Math.PI * (wood ? 175 : 102) * t) * Math.exp(-t * 50);
    return attack * (low * 0.8 * Math.exp(-t * 34) + 0.24 * thud);
  });
}

function chime(context) {
  function note(age, hz) {
    if (age < 0) return 0;
    const phase = 2 * Math.PI * hz * age;
    return Math.min(1, age / 0.006) * Math.exp(-age * 20) * (Math.sin(phase) + 0.18 * Math.sin(2 * phase));
  }
  return sample(context, 0.42, (t) => 0.28 * (note(t, 523.25) + note(t - 0.11, 659.25)));
}

function trickle(context) {
  const drops = [
    [0, 820],
    [0.035, 1240],
    [0.083, 940],
    [0.154, 1130],
  ];
  return sample(context, 0.25, (t) => {
    let sum = 0;
    for (const [onset, pitch] of drops) {
      const age = t - onset;
      if (age < 0) continue;
      const envelope = Math.min(1, age / 0.003) * Math.exp(-65 * age);
      sum += envelope * Math.sin(2 * Math.PI * (pitch + 1400 * age) * age);
    }
    return 0.15 * sum;
  });
}

export function createPlayAudio(initialVolume) {
  let volume = Number.isFinite(initialVolume) ? Math.max(0, Math.min(1, initialVolume)) : 0.5;
  let context, master, sounds, resuming;
  let disposed = false,
    nextStep = 0,
    nextPour = 0,
    nextMusic = 0,
    previousOutcome;
  const voices = new Map();

  function unlock() {
    if (disposed || document.hidden || volume <= 0) return false;
    try {
      if (!context) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return false;
        context = new Audio();
        master = context.createGain();
        master.gain.value = volume;
        master.connect(context.destination);
        sounds = {
          dirt: footstep(context, false),
          wood: footstep(context, true),
          water: trickle(context),
          preview: chime(context),
        };
      }
      if (context.state === 'running') return true;
      if (!resuming)
        resuming = context
          .resume()
          .then(
            () => context.state === 'running',
            () => false,
          )
          .finally(() => {
            resuming = null;
          });
      return resuming;
    } catch {
      return false;
    }
  }

  function stop(channel) {
    const voice = voices.get(channel);
    if (!voice) return;
    voices.delete(channel);
    voice.source.onended = null;
    voice.source.stop();
    voice.source.disconnect();
    voice.gain.disconnect();
  }

  function play(channel, buffer, level, rate = 1) {
    if (disposed || document.hidden || volume <= 0 || context?.state !== 'running') return;
    stop(channel);
    const source = context.createBufferSource(),
      gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = level;
    source.connect(gain);
    gain.connect(master);
    voices.set(channel, { source, gain });
    source.onended = () => {
      voices.delete(channel);
      source.disconnect();
      gain.disconnect();
    };
    source.start();
  }

  function setVolume(value) {
    if (!Number.isFinite(value) || disposed) return;
    volume = Math.max(0, Math.min(1, value));
    if (master) {
      master.gain.cancelScheduledValues(context.currentTime);
      if (volume === 0) master.gain.setValueAtTime(0, context.currentTime);
      else master.gain.setTargetAtTime(volume, context.currentTime, 0.008);
    }
    if (volume === 0) for (const channel of voices.keys()) stop(channel);
  }

  async function preview() {
    if (await unlock()) play('preview', sounds.preview, 1);
  }

  function update(world, dt) {
    if (!context || disposed || volume <= 0) return;
    if (document.hidden || dt <= 0 || context.state !== 'running') {
      stop('step');
      stop('pour');
      nextStep = nextPour = 0;
      return;
    }
    const { player, residents, time, map } = world;
    if (player.moving && time >= nextStep) {
      const deck = surfaceAt(map, player.x, player.z).kind === 'bridge';
      play('step', deck ? sounds.wood : sounds.dirt, 0.8, 0.95 + Math.random() * 0.1);
      nextStep = time + 0.36;
    }
    const green = world.living?.state.green;
    const nearbyMusic = green?.members.some((id) => {
      const actor = world.actor(id);
      return actor?.location === player.location && Math.hypot(actor.x - player.x, actor.z - player.z) < 6;
    });
    if (nearbyMusic && ['music', 'sing'].includes(green.activity) && time >= nextMusic) {
      const pitches = [1, 1.25, 1.5, 1.125];
      play('music', sounds.preview, 0.55, pitches[Math.floor(time / 0.8) % pitches.length]);
      nextMusic = time + 0.8;
    }
    const outcome = player.lastOutcome;
    if (outcome && outcome !== previousOutcome) {
      previousOutcome = outcome;
      if (outcome.status === 'completed') {
        if (['chop', 'dig', 'strike', 'swing'].includes(outcome.action)) play('work', sounds.wood, 1.1, 0.77);
        else if (
          [
            'pickup',
            'reel',
            'catch',
            'donate',
            'craft',
            'cook',
            'buy',
            'deliver',
            'collect',
            'claim-reward',
          ].includes(outcome.action)
        )
          play('result', sounds.preview, 0.55, 1.1);
      }
    }
    if (time < nextPour) return;
    let distance = player.mode === 'watering' ? 0 : 8;
    for (const resident of residents) {
      if (resident.mode === 'watering' && resident.location === player.location)
        distance = Math.min(
          distance,
          Math.hypot(resident.x - player.x, resident.y - player.y, resident.z - player.z),
        );
    }
    if (distance < 8) {
      play('pour', sounds.water, (1 - distance / 8) ** 2, 0.94 + Math.random() * 0.12);
      nextPour = time + 0.26;
    }
  }

  function silence() {
    for (const channel of voices.keys()) stop(channel);
  }
  const onVisibility = () => {
    if (document.hidden) silence();
  };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', silence);
  function dispose() {
    disposed = true;
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', silence);
    silence();
    master?.disconnect();
    if (context && context.state !== 'closed') context.close().catch(() => {});
  }
  return { unlock, setVolume, preview, update, dispose };
}
