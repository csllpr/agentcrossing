// Town time is measured in minutes after midnight. Its rate is in game
// seconds per elapsed simulation second; resident action timers stay in seconds.
export const DAY_MINUTES = 24 * 60;
export const DEFAULT_TIME_OF_DAY = 12 * 60;
export const DEFAULT_TIME_SCALE = 60;
export const TIME_SCALES = Object.freeze([0, 1, 60, 600, 3600]);

function wrap(minutes) {
  const withinDay = minutes % DAY_MINUTES;
  return withinDay < 0 ? (withinDay + DAY_MINUTES) % DAY_MINUTES : withinDay;
}

export function formatTime(minutes) {
  const minute = Math.floor(wrap(minutes + 1e-8));
  return [Math.floor(minute / 60), minute % 60].map((value) => String(value).padStart(2, '0')).join(':');
}

export function createDayClock(elapsedSeconds) {
  let start = DEFAULT_TIME_OF_DAY;
  let anchor = 0;
  let scale = DEFAULT_TIME_SCALE;

  function read() {
    return wrap(start + ((elapsedSeconds() - anchor) * scale) / 60);
  }

  return {
    get minutes() {
      return read();
    },
    get scale() {
      return scale;
    },
    setTime(minutes) {
      if (!Number.isFinite(minutes)) throw new RangeError('Time of day must be a finite number of minutes.');
      start = wrap(minutes);
      anchor = elapsedSeconds();
    },
    setScale(value) {
      if (!Number.isFinite(value) || value < 0)
        throw new RangeError('Clock speed must be finite and nonnegative.');
      if (value === scale) return;
      start = read();
      anchor = elapsedSeconds();
      scale = value;
    },
  };
}
