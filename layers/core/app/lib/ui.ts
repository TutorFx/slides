// Helper compartilhado pelas demos.

/** elemento animado por countUp: guarda o requestAnimationFrame em curso */
export type CountUpEl = HTMLElement & { _raf?: number }

/** Animates a number inside el from its current value to `to`. */
export function countUp(
  el: CountUpEl,
  to: number,
  { duration = 700, decimals = 0, suffix = '' }: { duration?: number; decimals?: number; suffix?: string } = {},
): void {
  const from = parseFloat(el.dataset.v ?? el.textContent ?? '') || 0
  const t0 = performance.now()
  cancelAnimationFrame(el._raf ?? 0) // (sem raf anterior: 0, como undefined, não cancela nada)
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / duration),
      e = 1 - Math.pow(1 - k, 3)
    el.textContent = (from + (to - from) * e).toFixed(decimals) + suffix
    if (k < 1) el._raf = requestAnimationFrame(step)
    else el.dataset.v = String(to)
  }
  el._raf = requestAnimationFrame(step)
}
