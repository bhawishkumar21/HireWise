"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { HudGauge } from "@/components/ui/hud-gauge";
import { SegmentedControl, SlidingTabsNav } from "@/components/ui/sliding-tabs";
import { Switch } from "@/components/ui/switch";

/** Stateful component demos for the design-system reference page. */
export function SwitchDemo() {
  const [on, setOn] = useState(true);
  return <Switch checked={on} onChange={setOn} label="Blind screening" description={on ? "Personal details hidden" : "Personal details visible"} />;
}

export function ModalDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Open modal
      </Button>
      {open && (
        <Modal
          open
          onClose={() => setOpen(false)}
          title="Example dialog"
          description="Dialogs use the native <dialog> element: focus is trapped and Esc closes it."
          footer={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => setOpen(false)}>Confirm</Button>
            </>
          }
        >
          <Field id="demo-input" label="Example field" hint="Hints sit under the control.">
            <Input id="demo-input" placeholder="Type something…" />
          </Field>
        </Modal>
      )}
    </>
  );
}

/** Progress ring: step through values to see the arc animate from the previous one. */
export function ProgressRingDemo() {
  const [v, setV] = useState(56);
  const done = Math.round((v / 100) * 9);
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div data-theme="dark" className="rounded-[1.25rem] bg-canvas p-4 text-fg" style={{ backgroundImage: "radial-gradient(70% 60% at 50% 45%, rgba(113,55,232,0.32), transparent 70%)" }}>
        <HudGauge value={v} segments={Array.from({ length: 9 }, (_, i) => i < done)} caption={`${done} of 9 done`} />
      </div>
      <div className="flex flex-wrap gap-2">
        {[22, 56, 78, 100].map((n) => (
          <Button key={n} size="sm" variant={n === v ? "primary" : "secondary"} onClick={() => setV(n)}>
            {n}%
          </Button>
        ))}
      </div>
    </div>
  );
}

/** Segmented control (calendar views) — the thumb slides between equal-width options. */
export function SegmentedDemo() {
  const [v, setV] = useState<"month" | "week" | "day">("month");
  return (
    <SegmentedControl
      label="Calendar view"
      value={v}
      onChange={setV}
      options={[
        { value: "month", label: "Month" },
        { value: "week", label: "Week" },
        { value: "day", label: "Day" },
      ]}
    />
  );
}

/** Sliding tabs: the indicator follows the selection (links here point at in-page anchors). */
export function TabsDemo() {
  const [active, setActive] = useState("#ds-tab-overview");
  const tabs = [
    { href: "#ds-tab-overview", label: "Overview" },
    { href: "#ds-tab-applications", label: "Applications" },
    { href: "#ds-tab-interviews", label: "Interviews" },
    { href: "#ds-tab-email-and-activity", label: "Email and activity" },
  ];
  return (
    <div onClickCapture={(e) => {
      const a = (e.target as HTMLElement).closest("a");
      if (a) {
        e.preventDefault();
        setActive(a.getAttribute("href") ?? active);
      }
    }}>
      <SlidingTabsNav tabs={tabs} active={active} label="Demo tabs" />
    </div>
  );
}
