"use client";

import { ListToolbar, SearchParamInput, SelectParam } from "@/components/filters/list-controls";

export function UserFilters() {
  return (
    <ListToolbar clearKeys={["q", "role", "status"]}>
      <SearchParamInput label="Search users" placeholder="Search name or email…" />
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <SelectParam
          name="role"
          label="Filter by access"
          options={[
            { value: "all", label: "All access levels" },
            { value: "hr", label: "HR" },
            { value: "candidate", label: "Candidate" },
            { value: "interviewer", label: "Interviewer" },
          ]}
        />
        <SelectParam
          name="status"
          label="Filter by status"
          options={[
            { value: "all", label: "All statuses" },
            { value: "active", label: "Active" },
            { value: "unconfirmed", label: "Email not confirmed" },
            { value: "deactivated", label: "Deactivated" },
          ]}
        />
      </div>
    </ListToolbar>
  );
}
