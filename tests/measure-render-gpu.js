// Evaluated inside the Play page by the desktop profilers.
export async function measureGpu() {
  const { Scene } = await import('/node_modules/three/build/three.module.js');
  const canvas = document.querySelector('canvas.world-canvas');
  const gl = canvas.getContext('webgl2');
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!timer) return { gpuTiming: 'unavailable', reason: 'Timer extension unavailable' };

  const target = timer.TIME_ELAPSED_EXT;
  const pending = [], samples = [];
  let active, reflectionPasses, frame = 0, timerId, lost;
  let reflectionTarget = null;
  const stats = window.__playStats;
  const frameHooks = 'beforeRender' in stats;
  const { onBeforeRender, onAfterRender } = Scene.prototype;
  try {
    return await new Promise((resolve) => {
      lost = () => resolve({ gpuTiming: 'unavailable', reason: 'WebGL context lost' });
      timerId = setTimeout(() => resolve({ gpuTiming: 'unavailable', reason: 'GPU query timed out' }), 30000);
      canvas.addEventListener('webglcontextlost', lost);

      function beginFrame() {
        const ready = [];
        while (pending.length && gl.getQueryParameter(pending[0].query, gl.QUERY_RESULT_AVAILABLE)) {
          const { query, reflectionPasses } = pending.shift();
          ready.push({ ns: gl.getQueryParameter(query, gl.QUERY_RESULT), reflectionPasses });
          gl.deleteQuery(query);
        }
        if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
          for (const { query } of pending) gl.deleteQuery(query);
          pending.length = 0;
          return;
        }
        if (ready.some(({ ns }) => !Number.isFinite(ns) || ns <= 0)) {
          resolve({ gpuTiming: 'unavailable', reason: 'Invalid elapsed time' });
          return;
        }
        samples.push(...ready);
        if (samples.length >= 120) {
          const batch = samples.slice(0, 120);
          const sorted = batch.map(({ ns }) => ns).sort((a, b) => a - b);
          const msAt = (q) => sorted[Math.ceil(q * sorted.length) - 1] / 1e6;
          const timedReflectionPasses = [...new Set(batch.map((sample) => sample.reflectionPasses))];
          resolve({ samples: batch.length, gpuP50Ms: msAt(0.5), gpuP95Ms: msAt(0.95), timedReflectionPasses, reflectionTarget });
          return;
        }
        if (++frame % 2) return;
        reflectionPasses = 0;
        active = gl.createQuery();
        if (active) gl.beginQuery(target, active);
        if (!active || gl.getQuery(target, gl.CURRENT_QUERY) !== active) {
          if (active) gl.deleteQuery(active);
          active = null;
          resolve({ gpuTiming: 'unavailable', reason: 'Could not start GPU query' });
        }
      }
      function endFrame() {
        if (active) {
          gl.endQuery(target);
          pending.push({ query: active, reflectionPasses });
          active = null;
        }
      }
      // Current Play exposes the whole render boundary, including prepasses and postprocessing.
      // Older checkouts render one outer scene and can use its scene callbacks.
      if (frameHooks) {
        stats.beforeRender = beginFrame;
        stats.afterRender = endFrame;
      }
      Scene.prototype.onBeforeRender = function (renderer, scene, camera, ...args) {
        onBeforeRender.call(this, renderer, scene, camera, ...args);
        if (renderer.domElement !== canvas) return;
        if (camera.userData.waterReflection) {
          const { width, height } = renderer.getRenderTarget();
          reflectionTarget ??= { width, height };
          if (active) reflectionPasses++;
        } else if (!frameHooks) {
          beginFrame();
        }
      };
      if (!frameHooks) Scene.prototype.onAfterRender = function (renderer, scene, camera) {
        onAfterRender.call(this, renderer, scene, camera);
        if (renderer.domElement === canvas && !camera.userData.waterReflection) endFrame();
      };
    });
  } finally {
    if (frameHooks) stats.beforeRender = stats.afterRender = null;
    clearTimeout(timerId);
    canvas.removeEventListener('webglcontextlost', lost);
    Scene.prototype.onBeforeRender = onBeforeRender;
    Scene.prototype.onAfterRender = onAfterRender;
    if (active && !gl.isContextLost()) {
      gl.endQuery(target);
      gl.deleteQuery(active);
    }
    for (const { query } of pending) gl.deleteQuery(query);
  }
}
