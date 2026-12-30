// Round axis ticks (1, 2, 2.5, 5 × a power of ten) covering a range.
export function niceTicks(lo: number, hi: number, target: number): { ticks: number[]; step: number; lo: number; hi: number } {
  let [a, b] = [Math.min(lo, hi), Math.max(lo, hi)];
  if (b - a < Math.max(Math.abs(a), Math.abs(b), 1e-300) * 1e-9) {
    // A flat series still needs a visible band around it.
    const pad = Math.abs(a) * 0.1 || 1;
    [a, b] = [a - pad, b + pad];
  }
  const raw = (b - a) / Math.max(1, target);
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = power * ([1, 2, 2.5, 5, 10].find((m) => m * power >= raw * 0.999999) ?? 10);
  const [first, last] = [Math.floor(a / step + 1e-9), Math.ceil(b / step - 1e-9)];
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)));
  return { ticks, step, lo: ticks[0], hi: ticks.at(-1)! };
}
