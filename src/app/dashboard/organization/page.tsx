"use client";

import { useEffect, useState } from "react";
import { Building2, Loader2 } from "lucide-react";
import { OrganizationTeamManager } from "@/components/orgs/OrganizationTeamManager";
import { Organization } from "@/lib/orgsStore";

export default function OrganizationPage() {
  const [org, setOrg] = useState<Organization | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/orgs/members")
      .then((res) => res.json())
      .then((res) => {
        if (res.success) setOrg(res.data);
      })
      .finally(() => setIsLoading(false));
  }, []);

  if (isLoading) {
    return (
      <div className="py-20 text-center space-y-3">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-xs text-slate-500">Loading organization workspace & staff permissions...</p>
      </div>
    );
  }

  if (!org) {
    return <div className="py-12 text-center text-xs text-rose-600">Failed to load organization profile.</div>;
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8 py-6 pb-12">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Building2 className="h-6 w-6 text-emerald-600" />
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            {org.name} Workspace
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-slate-600">
          Manage multi-tenant staff members, assign role-based access control (RBAC), and issue team invites.
        </p>
      </div>

      <OrganizationTeamManager initialOrg={org} />
    </div>
  );
}