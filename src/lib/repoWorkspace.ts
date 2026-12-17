// Shared workspace state for the owner console: repository info, branch tree, pending operations
// and the single reviewed-commit action. Every tab queues operations here; only the review dialog calls
// commit(), which sends the reviewed operations to the server's atomic GitHub commit endpoint.
import { useCallback, useEffect, useState } from "react";
import {
  commitRepoChanges, getRepoInfo, getRepoTree, newOpId,
} from "./githubApi";
import type {
  ConsoleApiError as ConsoleApiErrorType, PendingDraft, PendingOp, RepoCommitResult, RepoInfoView, RepoTree,
} from "./githubApi";

export type CommitOutcome = RepoCommitResult;

export type RepoWorkspace = {
  status: "loading" | "ready" | "error";
  info: RepoInfoView | null;
  branch: string;
  tree: RepoTree | null;
  treeLoading: boolean;
  error: string;
  pending: PendingOp[];
  committing: boolean;
  lastCommit: RepoCommitResult | null;
  reload: () => Promise<void>;
  pullLatest: () => Promise<void>;
  changeBranch: (branch: string) => Promise<void>;
  queue: (drafts: PendingDraft[]) => void;
  removePending: (id: string) => void;
  clearPending: () => void;
  commit: (message: string, opts?: { bulkConfirm?: string }) => Promise<RepoCommitResult>;
};

const errMessage = (e: unknown) => (e instanceof Error ? e.message : "Repository request failed.");

export function useRepoWorkspace(enabled: boolean): RepoWorkspace {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [info, setInfo] = useState<RepoInfoView | null>(null);
  const [branch, setBranch] = useState("");
  const [tree, setTree] = useState<RepoTree | null>(null);
  const [treeLoading, setTreeLoading] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<PendingOp[]>([]);
  const [committing, setCommitting] = useState(false);
  const [lastCommit, setLastCommit] = useState<RepoCommitResult | null>(null);

  const loadAll = useCallback(async () => {
    setStatus("loading"); setError("");
    try {
      const nextInfo = await getRepoInfo();
      setInfo(nextInfo);
      if (!nextInfo.configured) { setTree(null); setStatus("ready"); return; }
      const nextBranch = nextInfo.defaultBranch || "main";
      setBranch(nextBranch);
      setTreeLoading(true);
      const nextTree = await getRepoTree(nextBranch);
      setTree(nextTree);
      setTreeLoading(false);
      setStatus("ready");
    } catch (e) {
      setTreeLoading(false); setError(errMessage(e)); setStatus("error");
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void loadAll();
  }, [enabled, loadAll]);

  const reload = useCallback(async () => {
    await loadAll();
  }, [loadAll]);

  const pullLatest = useCallback(async () => {
    if (pending.length) throw new Error("Commit or discard the pending changes before pulling the latest branch.");
    if (!info?.configured) return;
    setError(""); setTreeLoading(true);
    try {
      const nextInfo = await getRepoInfo();
      setInfo(nextInfo);
      const nextBranch = branch || nextInfo.defaultBranch || "main";
      const nextTree = await getRepoTree(nextBranch);
      setTree(nextTree);
    } catch (e) {
      setError(errMessage(e));
      throw e;
    } finally { setTreeLoading(false); }
  }, [branch, info?.configured, pending.length]);

  const changeBranch = useCallback(async (nextBranch: string) => {
    if (pending.length) throw new Error("Commit or discard the pending changes before switching branches.");
    if (!info?.configured || nextBranch === branch) return;
    setBranch(nextBranch); setError(""); setTreeLoading(true); setTree(null);
    try {
      const nextTree = await getRepoTree(nextBranch);
      setTree(nextTree);
    } catch (e) {
      setError(errMessage(e));
      try { setTree(await getRepoTree(branch)); } catch { /* ignore */ }
    } finally { setTreeLoading(false); }
  }, [branch, info?.configured, pending.length]);

  const queue = useCallback((drafts: PendingDraft[]) => {
    setPending((prev) => {
      const next = [...prev];
      for (const draft of drafts) {
        const d = draft as PendingDraft;
        if (d.op === "write") {
          const idx = next.findIndex((x) => x.op === "write" && x.path === d.path && (x.expectedSha ?? null) === (d.expectedSha ?? null) && Boolean(x.upload) === Boolean(d.upload));
          if (idx >= 0) { next[idx] = { ...(next[idx] as typeof d & { id: string }), ...d, id: next[idx].id }; continue; }
          next.push({ ...d, id: newOpId() });
        } else if (d.op === "mkdir") {
          if (!next.some((x) => x.op === "mkdir" && x.path === d.path)) next.push({ ...d, id: newOpId() });
        } else {
          next.push({ ...d, id: newOpId() });
        }
      }
      return next;
    });
  }, []);

  const removePending = useCallback((id: string) => setPending((prev) => prev.filter((x) => x.id !== id)), []);
  const clearPending = useCallback(() => setPending([]), []);

  const commit = useCallback(async (message: string, opts?: { bulkConfirm?: string }) => {
    if (!tree) throw new Error("The repository tree is not loaded yet.");
    if (!pending.length) throw new Error("There are no pending changes to commit.");
    setCommitting(true);
    try {
      const ops = pending.map((op) => {
        const { id: _id, label: _label, ...rest } = op;
        if (rest.op === "delete") {
          const prefix = rest.path + "/";
          const under = tree.entries.filter((e) => e.path === rest.path || e.path.startsWith(prefix));
          const isDir = under.length > 1 || under.some((e) => e.path.startsWith(prefix)) || tree.entries.some((e) => e.type === "dir" && e.path === rest.path);
          return { ...rest, ...(isDir ? { recursive: true, ...(opts?.bulkConfirm ? { bulkConfirm: opts.bulkConfirm } : {}) } : {}) };
        }
        return rest;
      });
      const result = await commitRepoChanges({ branch, baseSha: tree.commitSha, message, confirm: "COMMIT", ops });
      setPending([]);
      setLastCommit(result);
      // The commit is already on GitHub at this point; a refresh failure must never turn success into an error.
      try {
        const [nextTree, nextInfo] = await Promise.all([getRepoTree(branch), getRepoInfo().catch(() => null)]);
        setTree(nextTree);
        if (nextInfo) setInfo(nextInfo);
      } catch { /* keep last known tree; user can Pull latest */ }
      return result;
    } finally { setCommitting(false); }
  }, [branch, pending, tree]);

  return { status, info, branch, tree, treeLoading, error, pending, committing, lastCommit, reload, pullLatest, changeBranch, queue, removePending, clearPending, commit };
}

/** Type helper for components that catch API errors from the repository client. */
export type RepoApiError = ConsoleApiErrorType;
