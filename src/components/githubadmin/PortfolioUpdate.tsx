import { useState, type FormEvent } from "react";
import {
  commitChanges,
  loadSnapshot,
  type GitHubSnapshot,
  type CommitOp,
  type StoredConnection,
} from "../../lib/githubAdmin";
import {
  analyze,
  compare,
  operation,
  target,
  type Review,
  type Row,
} from "../../lib/portfolioUpdate";
import {
  btnGhost,
  btnPrimary,
  cardClass,
  formatBytes,
  inputClass,
  labelClass,
} from "./ui";

import RepositoryPicker, { useRepositories } from "./RepositoryPicker";
import FileManager from "./FileManager";

const eligible = (r: Row) => r.status === "New" || r.status === "Changed";
const statuses = ["New", "Changed", "Same", "Excluded"];
const colors = [
  "text-emerald-300",
  "text-amber-300",
  "text-white/60",
  "text-rose-300",
];
export default function PortfolioUpdate({
  token,
  connection,
  refresh,
}: {
  token: string;
  connection: StoredConnection;
  refresh: () => Promise<unknown>;
}) {
  const { repos, status } = useRepositories(token);
  const [mode, setMode] = useState(0);
  const copy = mode === 1;
  const [workspace, setWorkspace] = useState<{dest: StoredConnection; snapshot: GitHubSnapshot}>();
  const [review, setReview] = useState<Review>();
  const [selected, setSelected] = useState(new Set<string>());
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [message, setMessage] = useState("Sync repository files");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ url: string; text: string }>();
  const [diff, setDiff] = useState<Awaited<ReturnType<typeof compare>>>();
  const rows = review?.rows ?? [];
  const visible = rows.filter(
    (r) =>
      (filter === "All" || filter === r.status) &&
      r.path.toLowerCase().includes(query.toLowerCase()),
  );
  const chosen = rows.filter((r) => eligible(r) && selected.has(r.path));
  const size = chosen.reduce((sum, r) => sum + r.size, 0);
  const destination = review
    ? `${review.dest.owner}/${review.dest.repo} · ${review.dest.branch}`
    : "";
  function reset() {
    setReview(undefined);
    setDiff(undefined);
    setSelected(new Set());
    setFilter("All");
    setQuery("");
    setError("");
  }
  async function run(label: string, action: () => Promise<void>) {
    if (busy) return;
    setBusy(label);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Request failed. Check your connection.",
      );
    } finally {
      setBusy("");
    }
  }
  function inspect(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    setResult(undefined);
    void run("Reading files and comparing with GitHub…", async () => {
      const dest = target(connection, value("dest"), value("branch"));
      if (mode === 2) {
        setWorkspace({dest, snapshot: await loadSnapshot(token, dest)});
        return;
      }
      const source = copy
        ? target(connection, value("source"), value("from"))
        : undefined;
      const next = await analyze(
        token,
        dest,
        source,
        data.get("zip") as File,
        data.has("strip"),
        value("prefix"),
      );
      setReview(next);
    });
  }
  function push() {
    if (
      !review ||
      !chosen.length ||
      !window.confirm(
        `Push ${chosen.length} files to ${destination}?\n${chosen.filter((r) => r.previous).length} replacements. No deletions. This may trigger deployment.`,
      )
    )
      return;
    void run("Preparing files…", async () => {
      const ops: CommitOp[] = [];
      for (const row of chosen) {
        setBusy(`Preparing ${ops.length + 1}/${chosen.length} · ${row.path}`);
        ops.push(await operation(token, review.source, row));
      }
      let done = 0;
      const change = await commitChanges(
        token,
        review.dest,
        review.snapshot,
        message,
        ops,
        (path) => setBusy(`Uploading ${++done}/${ops.length} · ${path}`),
      );
      setResult({
        url: change.htmlUrl,
        text: `${change.changed.length} pushed · ${rows.length - change.changed.length} skipped · ${change.sha.slice(0, 8)}`,
      });
      reset();
      try {
        await refresh();
      } catch {
        setError("Push completed. Reload to refresh the repository browser.");
      }
    });
  }
  function select(list: Row[], on: boolean) {
    const next = new Set(selected);
    for (const r of list.filter(eligible)) {
      if (on) next.add(r.path);
      else next.delete(r.path);
    }
    setSelected(next);
  }
  if (workspace) {
    const { dest, snapshot } = workspace;
    const reload = async () => {
      const next = await loadSnapshot(token, dest);
      setWorkspace(current => current?.dest === dest ? {dest, snapshot: next} : current);
      return next;
    };
    return <section className="space-y-5">
      <div className={`${cardClass} flex flex-wrap gap-4 items-center justify-between p-4`}>
        <strong className="break-all">Editing {dest.owner}/{dest.repo} · {dest.branch}</strong>
        <button className={btnGhost} onClick={() => {
          if (window.confirm('Leave this repository? Unsaved edits will be lost.')) setWorkspace(undefined);
        }}>Switch repository</button>
      </div>
      <FileManager token={token} connection={dest} snapshot={snapshot} refresh={reload}/>
    </section>;
  }
  return (
    <section
      className={`${cardClass} p-4 md:p-7 text-sm text-white/75 space-y-5`}
    >
      <div>
        <h2 className="text-xl font-bold text-white">GitHub uploader</h2>
        <p className="mt-2">
          Compare first. Only selected files are pushed, in one commit.
          Destination-only files stay untouched.
        </p>
      </div>
      {result && (
        <a
          className="block text-emerald-300 underline"
          href={result.url}
          target="_blank"
          rel="noreferrer"
        >
          {result.text} · View on GitHub ↗
        </a>
      )}
      <fieldset disabled={!!busy} className="min-w-0 space-y-5">
        {!review ? (
          <form onSubmit={inspect} className="space-y-5">
            <div className="flex flex-wrap gap-2">
              {["Upload ZIP", "Repository copy", "Manage files"].map((label, i) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={mode === i}
                  className={mode === i ? btnPrimary : btnGhost}
                  onClick={() => {
                    setMode(i);
                    reset();
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <p role="status">{status}</p>
            {copy && <RepositoryPicker token={token} repos={repos} initial={connection} source />}
            {mode === 0 && (
              <div className="rounded-2xl border border-dashed border-white/25 p-5 space-y-4">
                <label className="block">
                  Choose a ZIP · 64 MiB compressed, 100 MiB expanded
                  <input
                    type="file"
                    name="zip"
                    required
                    accept=".zip"
                    className="block w-full mt-3 file:mr-3 file:rounded-lg file:bg-white file:text-black file:px-4 file:py-2"
                  />
                </label>
                <label className="flex gap-2 items-start">
                  <input type="checkbox" name="strip" defaultChecked /> Remove
                  one enclosing folder if all files share it. Turn off for a ZIP
                  containing just src/ or public/.
                </label>
              </div>
            )}
            <RepositoryPicker token={token} repos={repos} initial={connection} />
            {mode !== 2 && <>
            <label className="grid gap-2">
              <span className={labelClass}>Destination folder · blank for root</span>
              <input className={inputClass} name="prefix" autoComplete="off" />
            </label>
            <p className="text-xs leading-5">
              Uses your unlocked GitHub access. Files over 25 MiB, common
              credentials and generated folders are excluded. Review for other
              secrets before pushing.
            </p>
            </>}
            <button className={btnPrimary}>{mode === 2 ? "Open repository →" : "Analyze files →"}</button>
          </form>
        ) : (
          <>
            <div className="break-all">
              {review.source && <span>{review.source.owner}/{review.source.repo} · {review.source.branch} → </span>}
              <strong className="text-white">{destination}</strong> ·{" "}
              {review.snapshot.headSha.slice(0, 8)}
              {review.wrapper && <p>Removed wrapper: {review.wrapper}</p>}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {statuses.map((s, i) => (
                <button
                  key={s}
                  aria-pressed={filter === s}
                  onClick={() => setFilter(filter === s ? "All" : s)}
                  className={`rounded-xl p-3 text-left border ${filter === s ? "border-white" : "border-white/10"} ${colors[i]}`}
                >
                  <b className="block text-2xl">
                    {rows.filter((r) => r.status === s).length}
                  </b>
                  {s}
                </button>
              ))}
            </div>
            <details>
              <summary className="cursor-pointer">
                {review.extra.length} destination-only files · kept
              </summary>
              <div className="max-h-40 overflow-auto break-all">
                {review.extra.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
            </details>
            <input
              type="search"
              aria-label="Filter by path"
              className={inputClass}
              placeholder="Filter by path…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="flex gap-2 flex-wrap">
              <button
                className={btnGhost}
                onClick={() => select(visible, true)}
              >
                Select visible ({visible.filter(eligible).length})
              </button>
              <button
                className={btnGhost}
                onClick={() => select(visible, false)}
              >
                Skip visible
              </button>
              <button
                className={btnGhost}
                onClick={() => setSelected(new Set())}
              >
                Clear all
              </button>
            </div>
            <div className="max-h-80 overflow-auto divide-y divide-white/10">
              {visible.map((r) => (
                <div
                  key={r.path}
                  className="py-3 flex flex-wrap items-center gap-2"
                >
                  <label className="flex flex-1 gap-3 min-w-36 break-all">
                    <input
                      type="checkbox"
                      checked={selected.has(r.path)}
                      disabled={!eligible(r)}
                      onChange={(e) => select([r], e.target.checked)}
                    />
                    {r.path}
                  </label>
                  <small>{formatBytes(r.size)}</small>
                  <span className={colors[statuses.indexOf(r.status)]}>
                    {r.status}
                  </span>
                  {eligible(r) && (
                    <button
                      className="underline text-sky-300"
                      onClick={() =>
                        void run("Loading comparison…", async () => {
                          setDiff(undefined);
                          setDiff(await compare(token, review, r));
                        })
                      }
                    >
                      Diff
                    </button>
                  )}
                </div>
              ))}
              {!visible.length && "No matching files"}
            </div>
            {diff && (
              <section>
                <button onClick={() => setDiff(undefined)} className={btnGhost}>
                  Close diff
                </button>{" "}
                <span className="break-all">{diff.path}</span>
                <div className="mt-2 grid grid-cols-2 max-h-96 overflow-auto bg-black/40">
                  {diff.lines.map((lines, i) => (
                    <div key={i}>
                      <b>{i ? "Incoming" : "Destination"}</b>
                      {lines.slice(0, 3000).map((line, j) => (
                        <pre
                          key={j}
                          className={`whitespace-pre-wrap break-all text-xs ${line !== diff.lines[1 - i][j] ? (i ? "bg-green-900/40" : "bg-red-900/40") : ""}`}
                        >
                          {j + 1} {line}
                        </pre>
                      ))}
                      {lines.length > 3000 && "Preview limited to 3,000 lines"}
                    </div>
                  ))}
                </div>
              </section>
            )}
            <label className="grid gap-2">
              Commit message
              <input
                className={inputClass}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            <div className="flex flex-wrap gap-3">
              <button
                className={btnPrimary}
                disabled={
                  !chosen.length ||
                  message.trim().length < 3 ||
                  size > 100 * 1024 * 1024
                }
                onClick={push}
              >
                Push {chosen.length} selected · {formatBytes(size)}
              </button>
              <button className={btnGhost} onClick={reset}>
                Cancel & clear
              </button>
            </div>
            {size > 100 * 1024 * 1024 && (
              <p>Select at most 100 MiB per commit.</p>
            )}
          </>
        )}
      </fieldset>
      {busy && (
        <p role="status" className="text-amber-200 break-all">
          {busy}
        </p>
      )}
      {error && (
        <p role="alert" className="text-red-300 break-words">
          {error}
        </p>
      )}
    </section>
  );
}
