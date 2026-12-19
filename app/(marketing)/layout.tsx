import type { ReactNode } from "react";
import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { MarketingHeader } from "@/components/marketing/marketing-header";
import "./landing.css";

/** Marks <html> for entrance animations only when motion is allowed (runs before the hero paints). */
const motionFlag = `try{if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.classList.add("hw-anim")}catch(e){}`;

/* Fonts (Archivo display, Geist body) come from the root layout, shared with every workspace. */
export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="hw-site flex min-h-dvh flex-col bg-canvas">
      <script dangerouslySetInnerHTML={{ __html: motionFlag }} />
      <MarketingHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <MarketingFooter />
    </div>
  );
}
