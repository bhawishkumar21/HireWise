import type { Metadata } from "next";
import { HrShell } from "@/components/layout/hr-shell";
import { ToastProvider } from "@/components/ui/toast";

export const metadata: Metadata = {
  title: { default: "HR workspace", template: "%s · HireWise HR" },
};

export default function HrLayout({ children }: LayoutProps<"/hr">) {
  return (
    <ToastProvider>
      <HrShell>{children}</HrShell>
    </ToastProvider>
  );
}
