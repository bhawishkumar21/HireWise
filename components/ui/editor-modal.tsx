"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Modal } from "@/components/ui/modal";

interface EditorModalProps {
  title: string;
  description?: ReactNode;
  /** True when the form differs from its initial values. */
  dirty: boolean;
  saving: boolean;
  error?: string | null;
  submitLabel?: string;
  size?: "md" | "lg";
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Modal form with an unsaved-changes guard: closing (Esc, backdrop, Cancel)
 * while the form is dirty asks for confirmation instead of discarding edits.
 */
export function EditorModal({
  title,
  description,
  dirty,
  saving,
  error,
  submitLabel = "Save",
  size = "md",
  onSubmit,
  onClose,
  children,
}: EditorModalProps) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const requestClose = () => {
    if (saving) return;
    if (dirty) setConfirmDiscard(true);
    else onClose();
  };

  return (
    <>
      <Modal
        open
        onClose={requestClose}
        title={title}
        description={description}
        size={size}
        footer={
          <>
            <Button variant="ghost" onClick={requestClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="editor-modal-form" loading={saving}>
              {submitLabel}
            </Button>
          </>
        }
      >
        <form
          id="editor-modal-form"
          noValidate
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            onSubmit();
          }}
          className="flex flex-col gap-5"
        >
          {children}
          {error && <Alert tone="danger">{error}</Alert>}
        </form>
      </Modal>
      <ConfirmDialog
        open={confirmDiscard}
        title="Discard unsaved changes?"
        description="You've made changes that haven't been saved. If you close now, they'll be lost."
        confirmLabel="Discard changes"
        tone="danger"
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => {
          setConfirmDiscard(false);
          onClose();
        }}
      />
    </>
  );
}
