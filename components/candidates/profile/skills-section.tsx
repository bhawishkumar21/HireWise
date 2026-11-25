"use client";

import { Plus, Sparkles, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { SKILL_CATEGORY_LABEL } from "@/lib/candidates/format";
import { SKILL_CATEGORIES, type SkillCategory, type SkillItem } from "@/lib/candidates/types";
import { skillSchema } from "@/lib/candidates/validation";
import { useProfileApi } from "./use-profile-api";

/** Skills grouped by category; added inline, removed with one click. */
export function SkillsSection({ skills, apiBase }: { skills: SkillItem[]; apiBase: string }) {
  const { run } = useProfileApi(apiBase);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<SkillCategory>("technical");
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  async function add(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = skillSchema.safeParse({ skill_name: name, category });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a skill");
      return;
    }
    if (skills.some((s) => s.skill_name.toLowerCase() === parsed.data.skill_name.toLowerCase())) {
      setError(`“${parsed.data.skill_name}” is already listed`);
      return;
    }
    setAdding(true);
    const res = await run("POST", "/sections/skills", parsed.data, `Added “${parsed.data.skill_name}”`);
    setAdding(false);
    if (res.ok) setName("");
    else setError(res.fieldErrors.skill_name ?? res.error);
  }

  async function remove(skill: SkillItem) {
    setRemoving(skill.skill_id);
    await run("DELETE", `/sections/skills/${skill.skill_id}`, undefined, `Removed “${skill.skill_name}”`);
    setRemoving(null);
  }

  const groups = SKILL_CATEGORIES.map((c) => ({ category: c, items: skills.filter((s) => s.category === c) })).filter((g) => g.items.length > 0);

  return (
    <Card as="section" id="skills" aria-labelledby="skills-title" className="scroll-mt-24">
      <CardHeader title={<span id="skills-title">Skills</span>} description="Technical skills, soft skills, tools and languages." />
      <form onSubmit={add} noValidate className="flex flex-col gap-2 px-5 pt-4 sm:flex-row sm:px-6">
        <Input
          aria-label="Skill name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          placeholder="Add a skill, e.g. PostgreSQL"
          maxLength={60}
          aria-invalid={!!error || undefined}
          aria-describedby="skill-error"
          className="flex-1"
        />
        <Select aria-label="Skill category" value={category} onChange={(e) => setCategory(e.target.value as SkillCategory)} wrapperClassName="w-full sm:w-40">
          {SKILL_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {SKILL_CATEGORY_LABEL[c]}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="secondary" loading={adding}>
          <Plus className="size-4" aria-hidden /> Add
        </Button>
      </form>
      {error && (
        <p id="skill-error" className="px-5 pt-1.5 text-xs font-medium text-danger-ink sm:px-6" role="alert">
          {error}
        </p>
      )}

      {groups.length === 0 ? (
        <EmptyState icon={<Sparkles />} title="No skills added" description="Skills help recruiters match the profile to roles." className="py-8" />
      ) : (
        <div className="flex flex-col gap-4 px-5 pt-4 pb-5 sm:px-6">
          {groups.map((g) => (
            <div key={g.category}>
              <p className="mb-2 text-xs font-semibold tracking-wider text-fg-subtle uppercase">{SKILL_CATEGORY_LABEL[g.category]}</p>
              <ul className="flex flex-wrap gap-1.5">
                {g.items.map((s) => (
                  <li
                    key={s.skill_id}
                    className={`inline-flex items-center gap-1 rounded-md border py-0.5 pr-1 pl-2 text-xs font-semibold transition-opacity ${
                      g.category === "technical" ? "border-brand/25 bg-brand-soft text-brand-ink" : "border-line bg-subtle text-fg-muted"
                    } ${removing === s.skill_id ? "opacity-40" : ""}`}
                  >
                    {s.skill_name}
                    <button
                      type="button"
                      onClick={() => remove(s)}
                      disabled={removing === s.skill_id}
                      aria-label={`Remove ${s.skill_name}`}
                      className="rounded p-0.5 opacity-70 hover:bg-fg/10 hover:opacity-100"
                    >
                      <X className="size-3" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
