"use client";

import { Pencil, Plus, Trash2, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EditorModal } from "@/components/ui/editor-modal";
import { EmptyState } from "@/components/ui/empty-state";
import type { ListSection } from "@/lib/candidates/types";
import { fieldErrorsOf } from "@/lib/validation";
import { useProfileApi } from "./use-profile-api";

export type FieldErrors = Record<string, string | undefined>;

export interface FieldsProps<F> {
  values: F;
  set: <K extends keyof F>(key: K, value: F[K]) => void;
  errors: FieldErrors;
}

export interface ListSectionConfig<Item, F> {
  section: Exclude<ListSection, "skills">;
  title: string;
  description: string;
  noun: string; // "education", "role", "project", "certification"
  icon: LucideIcon;
  emptyText: string;
  idOf: (item: Item) => string;
  labelOf: (item: Item) => string;
  emptyForm: F;
  toForm: (item: Item) => F;
  schema: z.ZodType;
  Fields: (props: FieldsProps<F>) => ReactNode;
  Item: (props: { item: Item }) => ReactNode;
}

type Editing<Item> = { mode: "add" } | { mode: "edit"; item: Item } | null;

/** A profile section holding many records, each added/edited in a modal. */
export function ListSectionCard<Item, F>({
  config,
  items,
  apiBase,
}: {
  config: ListSectionConfig<Item, F>;
  items: Item[];
  apiBase: string;
}) {
  const { run } = useProfileApi(apiBase);
  const [editing, setEditing] = useState<Editing<Item>>(null);
  const [initial, setInitial] = useState<F>(config.emptyForm);
  const [values, setValues] = useState<F>(config.emptyForm);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Item | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);
  const Icon = config.icon;

  function open(next: Editing<Item>) {
    const form = next && next.mode === "edit" ? config.toForm(next.item) : config.emptyForm;
    setInitial(form);
    setValues(form);
    setErrors({});
    setFormError(null);
    setEditing(next);
  }

  const set = <K extends keyof F>(key: K, value: F[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key as string]: undefined }));
  };

  async function submit() {
    setFormError(null);
    const parsed = config.schema.safeParse(values);
    if (!parsed.success) {
      const fe = fieldErrorsOf(parsed.error);
      setErrors(Object.fromEntries(Object.entries(fe).map(([k, v]) => [k, v?.[0]])));
      setFormError("Please fix the highlighted fields.");
      return;
    }
    setSaving(true);
    const isEdit = editing?.mode === "edit";
    const path = isEdit ? `/sections/${config.section}/${config.idOf((editing as { item: Item }).item)}` : `/sections/${config.section}`;
    const res = await run(isEdit ? "PATCH" : "POST", path, parsed.data, isEdit ? `${capitalize(config.noun)} updated` : `${capitalize(config.noun)} added`);
    setSaving(false);
    if (res.ok) setEditing(null);
    else {
      setErrors(res.fieldErrors);
      setFormError(res.error);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusyDelete(true);
    const res = await run("DELETE", `/sections/${config.section}/${config.idOf(deleting)}`, undefined, `${capitalize(config.noun)} removed`);
    setBusyDelete(false);
    if (res.ok) setDeleting(null);
  }

  return (
    <Card as="section" id={config.section} aria-labelledby={`${config.section}-title`} className="scroll-mt-24">
      <CardHeader
        title={<span id={`${config.section}-title`}>{config.title}</span>}
        description={config.description}
        action={
          <Button size="sm" variant="secondary" onClick={() => open({ mode: "add" })}>
            <Plus className="size-4" aria-hidden /> Add
          </Button>
        }
      />
      {items.length === 0 ? (
        <EmptyState icon={<Icon />} title={`No ${config.noun} added`} description={config.emptyText} className="py-8" />
      ) : (
        <ul className="divide-y divide-line px-5 pt-2 pb-3 sm:px-6">
          {items.map((item) => (
            <li key={config.idOf(item)} className="group flex items-start gap-3 py-4">
              <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-subtle text-fg-subtle">
                <Icon className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <config.Item item={item} />
              </div>
              <div className="flex shrink-0 gap-0.5 sm:opacity-60 sm:transition-opacity sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                <button
                  type="button"
                  onClick={() => open({ mode: "edit", item })}
                  aria-label={`Edit ${config.labelOf(item)}`}
                  className="inline-flex size-8 items-center justify-center rounded-md text-fg-subtle hover:bg-subtle hover:text-fg"
                >
                  <Pencil className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleting(item)}
                  aria-label={`Delete ${config.labelOf(item)}`}
                  className="inline-flex size-8 items-center justify-center rounded-md text-fg-subtle hover:bg-danger-soft hover:text-danger-ink"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <EditorModal
          title={`${editing.mode === "add" ? "Add" : "Edit"} ${config.noun}`}
          dirty={JSON.stringify(values) !== JSON.stringify(initial)}
          saving={saving}
          error={formError}
          submitLabel={editing.mode === "add" ? "Add" : "Save changes"}
          size="lg"
          onSubmit={submit}
          onClose={() => setEditing(null)}
        >
          <config.Fields values={values} set={set} errors={errors} />
        </EditorModal>
      )}

      <ConfirmDialog
        open={deleting !== null}
        title={`Delete this ${config.noun}?`}
        description={deleting ? <>“{config.labelOf(deleting)}” will be removed from the profile.</> : null}
        confirmLabel="Delete"
        tone="danger"
        loading={busyDelete}
        onCancel={() => setDeleting(null)}
        onConfirm={confirmDelete}
      />
    </Card>
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
