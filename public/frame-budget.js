// Observe wall-clock frame intervals, never the simulation's clamped step.
// Sustained overload lowers the render target. Recovery is intentionally slower.
export function frameBudget() {
  const scales = [1, .875, .75];
  let tier = 0, elapsed = 0, count = 0, fast = 0, cooldown = 1;
  function reset() {
    elapsed = count = fast = 0;
    cooldown = 1;
  }
  return {
    get scale() { return scales[tier]; },
    reset,
    fullSize() { tier = 0; reset(); },
    sample(seconds) {
      if (!(seconds > 0) || seconds > .5) { reset(); return false; }
      if (cooldown > 0) { cooldown -= seconds; return false; }
      elapsed += Math.min(seconds, .1);
      count++;
      if (elapsed < 1.5) return false;
      const fps = count / elapsed;
      elapsed = count = 0;
      fast = fps >= 58 ? fast + 1 : 0;
      if (fps < 51 && tier < scales.length - 1) tier++;
      else if (fast >= 5 && tier > 0) tier--;
      else return false;
      reset();
      return true;
    },
  };
}
