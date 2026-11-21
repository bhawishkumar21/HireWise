import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

/**
 * Accordion row built on native <details> (keyboard + screen reader support
 * for free). Stack several inside <DisclosureGroup>.
 */
export function Disclosure({ title, meta, children }: { title: ReactNode; meta?: ReactNode; children: ReactNode }) {
  return (
    <details className="group">
      <summary className="flex cursor-pointer items-center gap-2 px-4 py-2.5 text-sm transition-colors select-none hover:bg-subtle/70">
        <ChevronRight className="chevron size-3.5 text-fg-subtle transition-transform duration-200" aria-hidden />
        <span className="font-semibold text-fg">{title}</span>
        {meta && <span className="ml-auto text-xs text-fg-subtle">{meta}</span>}
      </summary>
      <div className="animate-fade px-4 pt-1 pb-4">{children}</div>
    </details>
  );
}

export function DisclosureGroup({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-line overflow-hidden rounded-xl border border-line">{children}</div>;
}
