"use client";

import { Camera, Link2, Mail, MapPin, Pencil, Phone, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EditorModal } from "@/components/ui/editor-modal";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { AVATAR_ACCEPT, checkAvatarFile } from "@/lib/candidates/storage";
import type { CandidateRecord, CandidateStatus } from "@/lib/candidates/types";
import { hrPersonalInfoSchema, personalInfoSchema } from "@/lib/candidates/validation";
import { uploadWithProgress } from "@/lib/client-api";
import { formatDateUTC } from "@/lib/format";
import { fieldErrorsOf } from "@/lib/validation";
import { useProfileApi } from "./use-profile-api";

interface ProfileHeaderProps {
  candidate: CandidateRecord;
  avatarUrl: string | null;
  apiBase: string;
  /** HR sees status/email controls and account details. */
  mode: "hr" | "candidate";
  /** Open the personal-info editor on mount (e.g. from a list "Edit" action). */
  startEditing?: boolean;
  /** Use h2 when the page already has an h1. */
  headingAs?: "h1" | "h2";
}

export function ProfileHeader({ candidate: c, avatarUrl, apiBase, mode, startEditing = false, headingAs: Heading = "h1" }: ProfileHeaderProps) {
  const [editing, setEditing] = useState(startEditing);
  const [removingPhoto, setRemovingPhoto] = useState(false);
  const [photoBusy, setPhotoBusy] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { run, refresh } = useProfileApi(apiBase);
  const toast = useToast();

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    const check = checkAvatarFile(file);
    if ("error" in check) {
      toast.error("Photo not uploaded", check.error);
      return;
    }
    const form = new FormData();
    form.set("file", file);
    setPhotoBusy(0);
    const res = await uploadWithProgress(`${apiBase}/avatar`, form, setPhotoBusy);
    setPhotoBusy(null);
    if (fileRef.current) fileRef.current.value = "";
    if (res.ok) {
      toast.success("Profile photo updated");
      refresh();
    } else toast.error("Photo not uploaded", res.error);
  }

  return (
    <Card as="section" id="personal" aria-label="Personal information" className="scroll-mt-24 overflow-hidden">
      <div className="h-20 bg-[linear-gradient(120deg,var(--brand-soft),transparent_70%)] sm:h-24" aria-hidden />
      <div className="flex flex-col gap-5 px-5 pb-6 sm:flex-row sm:items-end sm:px-6">
        <div className="relative -mt-12 w-fit">
          <Avatar name={c.full_name} src={avatarUrl} size="xl" className="ring-4 ring-surface" />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={photoBusy !== null}
            aria-label={avatarUrl ? "Change profile photo" : "Upload profile photo"}
            className="absolute -right-1 -bottom-1 inline-flex size-8 items-center justify-center rounded-full border border-line bg-surface-raised text-fg-muted shadow-sm transition-colors hover:text-fg disabled:opacity-60"
          >
            {photoBusy !== null ? <span className="text-[0.625rem] font-bold tabular-nums">{photoBusy}%</span> : <Camera className="size-4" aria-hidden />}
          </button>
          <input ref={fileRef} type="file" accept={AVATAR_ACCEPT} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Heading className="text-2xl font-bold tracking-tight text-fg">{c.full_name}</Heading>
            {mode === "hr" && (
              <Badge tone={c.status === "active" ? "success" : "neutral"} dot={c.status === "active" ? "var(--success)" : "var(--fg-subtle)"}>
                {c.status === "active" ? "Active" : "Inactive"}
              </Badge>
            )}
            {mode === "hr" && <Badge tone={c.user_id ? "brand" : "neutral"}>{c.user_id ? "Has account" : "HR-created"}</Badge>}
          </div>
          <p className="mt-0.5 text-[0.9375rem] text-fg-muted">{c.professional_headline || <span className="text-fg-subtle italic">No headline yet</span>}</p>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-fg-muted">
            <li className="inline-flex items-center gap-1.5">
              <Mail className="size-4 text-fg-subtle" aria-hidden />
              <a href={`mailto:${c.email}`} className="hover:text-brand-ink hover:underline">
                {c.email}
              </a>
            </li>
            {c.phone && (
              <li className="inline-flex items-center gap-1.5">
                <Phone className="size-4 text-fg-subtle" aria-hidden /> {c.phone}
              </li>
            )}
            {c.location && (
              <li className="inline-flex items-center gap-1.5">
                <MapPin className="size-4 text-fg-subtle" aria-hidden /> {c.location}
              </li>
            )}
            {(
              [
                ["LinkedIn", c.linkedin_url],
                ["GitHub", c.github_url],
                ["Portfolio", c.portfolio_url],
              ] as const
            ).map(([label, url]) =>
              url ? (
                <li key={label} className="inline-flex items-center gap-1.5">
                  <Link2 className="size-4 text-fg-subtle" aria-hidden />
                  <a href={url} target="_blank" rel="noopener noreferrer" className="hover:text-brand-ink hover:underline">
                    {label}
                  </a>
                </li>
              ) : null,
            )}
          </ul>
          <p className="mt-2 text-xs text-fg-subtle">
            Profile created {formatDateUTC(c.created_at)} · Last updated {formatDateUTC(c.updated_at)}
          </p>
        </div>

        <div className="flex gap-2">
          {avatarUrl && (
            <Button variant="ghost" size="sm" onClick={() => setRemovingPhoto(true)}>
              <Trash2 className="size-4" aria-hidden /> Photo
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
            <Pencil className="size-4" aria-hidden /> Edit details
          </Button>
        </div>
      </div>

      {editing && <PersonalInfoEditor candidate={c} mode={mode} apiBase={apiBase} onClose={() => setEditing(false)} />}

      <ConfirmDialog
        open={removingPhoto}
        title="Remove profile photo?"
        description="The photo will be deleted. You can upload a new one at any time."
        confirmLabel="Remove photo"
        tone="danger"
        onCancel={() => setRemovingPhoto(false)}
        onConfirm={async () => {
          const res = await run("DELETE", "/avatar", undefined, "Profile photo removed");
          if (res.ok) setRemovingPhoto(false);
        }}
      />
    </Card>
  );
}

interface PersonalForm {
  full_name: string;
  email: string;
  phone: string;
  location: string;
  professional_headline: string;
  linkedin_url: string;
  github_url: string;
  portfolio_url: string;
  status: CandidateStatus;
}

function PersonalInfoEditor({
  candidate: c,
  mode,
  apiBase,
  onClose,
}: {
  candidate: CandidateRecord;
  mode: "hr" | "candidate";
  apiBase: string;
  onClose: () => void;
}) {
  const initial: PersonalForm = {
    full_name: c.full_name,
    email: c.email,
    phone: c.phone ?? "",
    location: c.location,
    professional_headline: c.professional_headline,
    linkedin_url: c.linkedin_url ?? "",
    github_url: c.github_url ?? "",
    portfolio_url: c.portfolio_url ?? "",
    status: c.status,
  };
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { run } = useProfileApi(apiBase);

  const set = <K extends keyof PersonalForm>(k: K, v: PersonalForm[K]) => {
    setValues((s) => ({ ...s, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  async function submit() {
    setFormError(null);
    const payload =
      mode === "hr"
        ? values
        : {
            full_name: values.full_name,
            phone: values.phone,
            location: values.location,
            professional_headline: values.professional_headline,
            linkedin_url: values.linkedin_url,
            github_url: values.github_url,
            portfolio_url: values.portfolio_url,
          };
    const parsed = (mode === "hr" ? hrPersonalInfoSchema : personalInfoSchema).safeParse(payload);
    if (!parsed.success) {
      setErrors(Object.fromEntries(Object.entries(fieldErrorsOf(parsed.error)).map(([k, v]) => [k, v?.[0]])));
      setFormError("Please fix the highlighted fields.");
      return;
    }
    setSaving(true);
    const res = await run("PATCH", "", { part: "personal", ...parsed.data }, "Personal information saved");
    setSaving(false);
    if (res.ok) onClose();
    else {
      setErrors(res.fieldErrors);
      setFormError(res.error);
    }
  }

  const emailLocked = mode === "candidate" || Boolean(c.user_id);

  return (
    <EditorModal
      title="Personal information"
      dirty={JSON.stringify(values) !== JSON.stringify(initial)}
      saving={saving}
      error={formError}
      submitLabel="Save changes"
      size="lg"
      onSubmit={submit}
      onClose={onClose}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="p-name" label="Full name" error={errors.full_name}>
          <Input id="p-name" value={values.full_name} onChange={(e) => set("full_name", e.target.value)} maxLength={120} autoComplete="name" aria-invalid={!!errors.full_name || undefined} />
        </Field>
        <Field
          id="p-email"
          label="Email"
          error={errors.email}
          hint={emailLocked ? (mode === "candidate" ? "Your sign-in email. Contact HR to change it." : "Used to sign in, so only the candidate can change it.") : undefined}
        >
          <Input id="p-email" type="email" value={values.email} disabled={emailLocked} onChange={(e) => set("email", e.target.value)} aria-invalid={!!errors.email || undefined} />
        </Field>
        <Field id="p-phone" label="Phone" aside="Optional" error={errors.phone}>
          <Input id="p-phone" type="tel" value={values.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+92 300 1234567" autoComplete="tel" aria-invalid={!!errors.phone || undefined} />
        </Field>
        <Field id="p-location" label="Location" aside="Optional" error={errors.location}>
          <Input id="p-location" value={values.location} onChange={(e) => set("location", e.target.value)} placeholder="City, Country" maxLength={120} />
        </Field>
        <Field id="p-headline" label="Professional headline" aside={`${values.professional_headline.length}/160`} error={errors.professional_headline} className="sm:col-span-2">
          <Input
            id="p-headline"
            value={values.professional_headline}
            onChange={(e) => set("professional_headline", e.target.value)}
            placeholder="e.g. Full-stack developer · React & PostgreSQL"
            maxLength={160}
          />
        </Field>
        <Field id="p-linkedin" label="LinkedIn" aside="Optional" error={errors.linkedin_url}>
          <Input id="p-linkedin" type="url" value={values.linkedin_url} onChange={(e) => set("linkedin_url", e.target.value)} placeholder="https://linkedin.com/in/…" aria-invalid={!!errors.linkedin_url || undefined} />
        </Field>
        <Field id="p-github" label="GitHub" aside="Optional" error={errors.github_url}>
          <Input id="p-github" type="url" value={values.github_url} onChange={(e) => set("github_url", e.target.value)} placeholder="https://github.com/…" aria-invalid={!!errors.github_url || undefined} />
        </Field>
        <Field id="p-portfolio" label="Portfolio website" aside="Optional" error={errors.portfolio_url} className="sm:col-span-2">
          <Input id="p-portfolio" type="url" value={values.portfolio_url} onChange={(e) => set("portfolio_url", e.target.value)} placeholder="https://" aria-invalid={!!errors.portfolio_url || undefined} />
        </Field>
        {mode === "hr" && (
          <Field id="p-status" label="Status" hint="Inactive candidates are kept but hidden from active counts." error={errors.status}>
            <Select id="p-status" value={values.status} onChange={(e) => set("status", e.target.value as CandidateStatus)}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
        )}
      </div>
    </EditorModal>
  );
}
