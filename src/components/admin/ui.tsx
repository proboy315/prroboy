import type { ReactNode } from "react";
import type { RepoWorkspace } from "../../lib/repoWorkspace";

export type ToastFn = (type: "ok" | "err" | "info", msg: string) => void;

/** Loading / error / not-configured guards shared by the repository-backed tabs. */
export function RepoGate({ repo, onRetry, children }: { repo: RepoWorkspace; onRetry?: () => void; children: ReactNode }) {
  if (repo.status === "loading") return <div className="ac-empty"><span className="ac-spinner" aria-hidden="true" /> Loading repository connection…</div>;
  if (repo.status === "error") {
    return (
      <div className="ac-alert ac-alert-error" role="alert">
        <strong>Repository connection failed.</strong>
        <p>{repo.error || "The server could not reach GitHub."}</p>
        <button type="button" className="ac-btn ac-btn-sm" onClick={() => void (onRetry || repo.reload)()}>Try again</button>
      </div>
    );
  }
  if (!repo.info) return <div className="ac-empty">Repository information is unavailable.</div>;
  if (!repo.info.configured) {
    return (
      <div className="ac-alert ac-alert-warn">
        <strong>GitHub repository access is not configured on the server.</strong>
        <p>The secure file manager and media library need the server-side GitHub App. This is an intentional limitation rather than a simulated file manager.</p>
        <p>Missing environment variables (values are never shown):</p>
        <div className="ac-chiplist">{(repo.info.missing || []).map((m) => <code key={m}>{m}</code>)}</div>
        <p className="ac-muted">Add the GitHub App credentials from <code>.env.example</code> in your Vercel/Netlify project settings and redeploy. The App must be installed only on <code>proboy315/prroboy</code> with Contents: read &amp; write and Metadata: read-only. The admin password and GitHub tokens are never placed in environment variables.</p>
      </div>
    );
  }
  if (repo.treeLoading) return <div className="ac-empty"><span className="ac-spinner" aria-hidden="true" /> Loading branch tree…</div>;
  if (!repo.tree) return <div className="ac-alert ac-alert-warn">No tree is loaded for this branch. Use <em>Pull latest</em> or pick another branch.</div>;
  return <>{children}</>;
}

/** Shared dirty-indicator + focusable-screen-reader helper for the console. */
export function RequiredMark() {
  return <span className="ac-required" aria-hidden="true"> *</span>;
}
