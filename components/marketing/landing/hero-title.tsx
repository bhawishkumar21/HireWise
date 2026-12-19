import type { CSSProperties } from "react";
import { neonAt } from "@/lib/neon";

/*
 * Hero headline: the brand name, large, then one sentence that says what the
 * product does — "HireWise reads every CV, matches it to the role and runs
 * your hiring pipeline."
 *
 * Entrance is pure CSS (landing.css → .hw-bc / .hw-sw), so the largest paint
 * never waits for JavaScript and there is nothing to hydrate:
 *  - each letter of "HireWise" turns up out of a mask with a slight 3D tilt,
 *    while a colour wave (purple → pink) passes through it and settles: "Hire"
 *    in ink, "Wise" on the neon ramp, like the logo;
 *  - the sentence follows word by word.
 * Screen readers get the sentence once (sr-only); the split is aria-hidden.
 * Reduced motion: no animation, final colours.
 */

const BRAND = "HireWise";
const SENTENCE: { w: string; tone?: string }[] = [
  { w: "reads" },
  { w: "every" },
  { w: "CV,", tone: "text-brand-ink" },
  { w: "matches" },
  { w: "it" },
  { w: "to" },
  { w: "the" },
  { w: "role", tone: "text-ai-ink" },
  { w: "and" },
  { w: "runs" },
  { w: "your" },
  { w: "hiring", tone: "text-pink-ink" },
  { w: "pipeline.", tone: "text-pink-ink" },
];

export function HeroTitle({ id }: { id: string }) {
  return (
    <h1 id={id} className="hw-hero-title">
      <span className="sr-only">HireWise reads every CV, matches it to the role and runs your hiring pipeline.</span>
      <span aria-hidden className="hw-brand">
        {[...BRAND].map((ch, i) => (
          <span key={i} className="hw-bc" style={{ "--i": i, ...(i >= 4 ? { color: neonAt((i - 4) / 3) } : null) } as CSSProperties}>
            {ch}
          </span>
        ))}
      </span>
      <span aria-hidden className="hw-sub">
        {SENTENCE.map((x, i) => (
          <span key={i}>
            <span className={`hw-sw ${x.tone ?? ""}`} style={{ "--i": i } as CSSProperties}>
              {x.w}
            </span>
            {i < SENTENCE.length - 1 ? " " : null}
          </span>
        ))}
      </span>
    </h1>
  );
}
