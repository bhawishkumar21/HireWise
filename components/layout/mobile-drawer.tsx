"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

interface MobileDrawerProps {
  label: string;
  side?: "left" | "right";
  /** Render prop so links inside can close the drawer on navigation. */
  children: (close: () => void) => ReactNode;
  className?: string;
}

/** Off-canvas navigation for small screens, built on a modal <dialog>. */
export function MobileDrawer({ label, side = "left", children, className }: MobileDrawerProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const close = () => setOpen(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Open ${label}`}
        aria-expanded={open}
        className={cn(
          "inline-flex size-9 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-subtle hover:text-fg",
          className,
        )}
      >
        <Menu className="size-5" aria-hidden />
      </button>
      <dialog
        ref={ref}
        onClose={close}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        aria-label={label}
        className={cn(
          "m-0 h-dvh max-h-none w-[min(20rem,calc(100%-3rem))] max-w-none border-line bg-surface p-0 text-fg shadow-lg",
          side === "left" ? "drawer-left mr-auto border-r" : "drawer-right ml-auto border-l",
        )}
      >
        <div className="flex h-full flex-col">
          <div className="flex justify-end p-3">
            <button
              type="button"
              onClick={close}
              aria-label="Close menu"
              className="inline-flex size-9 items-center justify-center rounded-lg text-fg-subtle hover:bg-subtle hover:text-fg"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-3 pb-6">{children(close)}</div>
        </div>
      </dialog>
    </>
  );
}
