import type { Metadata, Viewport } from "next";
import { Archivo, Geist, JetBrains_Mono } from "next/font/google";
import "./globals.css";

/* Interface type: Geist — product-grade, compact, highly legible in tables. */
const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
  display: "swap",
});

/* Display type: Archivo with its width axis — condensed for kinetic headlines,
   expanded for the oversized editorial words on the public site. */
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "HireWise — AI-assisted recruitment", template: "%s · HireWise" },
  description:
    "HireWise is an AI-assisted recruitment workspace for HR teams, interviewers and candidates: jobs, resume screening, pipelines, interviews and hiring decisions.",
  applicationName: "HireWise",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f5fb" },
    { media: "(prefers-color-scheme: dark)", color: "#050509" },
  ],
};

/** Runs before first paint: stored choice → light (HireWise's default theme). */
const themeScript = `(function(){try{var t=localStorage.getItem("hirewise-theme");if(t!=="light"&&t!=="dark"){t="light"}document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="light"
      suppressHydrationWarning
      className={`${geist.variable} ${archivo.variable} ${jetbrains.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
