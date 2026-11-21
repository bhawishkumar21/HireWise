"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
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
