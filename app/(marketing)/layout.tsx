import { Bricolage_Grotesque } from "next/font/google";
import type { ReactNode } from "react";
import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { MarketingHeader } from "@/components/marketing/marketing-header";
import "./landing.css";

/* Display face for the public site only; the app keeps Plus Jakarta Sans. */
const display = Bricolage_Grotesque({
  variable: "--font-display",
  subsets: ["latin"],
  axes: ["opsz"],
  display: "swap",
});

/** Marks <html> for entrance animations only when motion is allowed (runs before the hero paints). */
const motionFlag = `try{if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.classList.add("hw-anim")}catch(e){}`;

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${display.variable} hw-site flex min-h-dvh flex-col bg-canvas`}>
      <script dangerouslySetInnerHTML={{ __html: motionFlag }} />
      <MarketingHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <MarketingFooter />
    </div>
  );
}
