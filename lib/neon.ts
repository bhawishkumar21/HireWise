/**
 * A colour on the HireWise neon ramp, t ∈ [0, 1]: purple → blue → pink.
 * Built from the theme's tone tokens, so it adapts to light and dark.
 * Used to give letters a stepped gradient that survives per-letter transforms.
 */
export function neonAt(t: number) {
  const p = Math.round((t < 0.5 ? t * 2 : (t - 0.5) * 2) * 100);
  return t < 0.5
    ? `color-mix(in oklab, var(--tone-2) ${p}%, var(--tone-1))`
    : `color-mix(in oklab, var(--tone-3) ${p}%, var(--tone-2))`;
}
