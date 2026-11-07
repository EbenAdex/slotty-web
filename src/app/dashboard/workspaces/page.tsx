"use client";

import { useEffect, useState } from "react";
import { FolderKanban, Loader2 } from "lucide-react";
import { WorkspaceManager } from "@/components/workspaces/WorkspaceManager";
import { Workspace } from "@/lib/workspacesStore";

interface WorkspaceData {
  activeWorkspace: Workspace;
  workspaces: Workspace[];
}

export default function WorkspacesPage() {
  const [data, setData] = useState<WorkspaceData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/workspaces")
      .then((res) => res.json())
      .then((res) => {
        if (res.success) setData(res.data);
      })
      .finally(() => setIsLoading(false));
  }, []);

  if (isLoading) {
    return (
      <div className="py-20 text-center space-y-3">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-xs text-slate-500">Loading organizer sub-accounts & brand workspaces...</p>
      </div>
    );
  }

  if (!data) {
    return <div className="py-12 text-center text-xs text-rose-600">Failed to load workspaces profile.</div>;
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8 py-6 pb-12">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <FolderKanban className="h-6 w-6 text-emerald-600" />
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Sub-Accounts & Organizer Workspaces
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-slate-600">
          Manage separate event organizer brands, client sub-accounts, and distinct revenue profiles.
        </p>
      </div>

      <WorkspaceManager initialActive={data.activeWorkspace} initialWorkspaces={data.workspaces} />
    </div>
  );
}