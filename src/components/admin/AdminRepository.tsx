import { useEffect, useMemo, useState } from "react";
import { fmtDate, timeAgo } from "../../lib/adminApi";
import {
  buildRawUrl, cleanPath, createRepoBackup, dirnameOf, getRepoBackups, getRepoCommits, getRepoFile, joinPath,
  pathProblem, unsafeSvgMessage, type RepoBackup, type RepoCommit,
} from "../../lib/githubApi";
import type { RepoWorkspace } from "../../lib/repoWorkspace";
import CodeEditor from "./CodeEditor";
import { RepoGate, type ToastFn } from "./ui";

type Props = { repo: RepoWorkspace; toast: ToastFn; onReview: () => void };
type SortKey = "name" | "size" | "type";
type Item = { path: string; type: "file" | "dir"; size?: number; sha?: string; virtual?: boolean; pending?: boolean; pendingDelete?: boolean };
type Editing = { path: string; content: string; original: string; sha: string | null; isNew: boolean; source: "repo" | "pending" | "new" | "restore"; size: number; commitSha: string };
type BlockedFile = { path: string; size: number; mime: string; tooLarge: boolean };

const SIZE = (n?: number) => {
  const v = Number(n); if (!Number.isFinite(v)) return "—";
  if (v < 1024) return `${v} B`; if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`; return `${(v / (1024 * 1024)).toFixed(2)} MB`;
};
const errMsg = (e: unknown) => (e instanceof Error ? e.message : "The operation failed.");

export default function AdminRepository({ repo, toast, onReview }: Props) {
  const [dir, setDir] = useState("");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("name");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const [blocked, setBlocked] = useState<BlockedFile | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyPath, setHistoryPath] = useState("");
  const [history, setHistory] = useState<RepoCommit[]>([]);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [preview, setPreview] = useState<{ commit: RepoCommit; text: string | null } | null>(null);
  const [backupOpen, setBackupOpen] = useState(false);
  const [backups, setBackups] = useState<RepoBackup[]>([]);
  const [backupBusy, setBackupBusy] = useState(false);
  const tree = repo.tree;

  const allDirs = useMemo(() => {
    const set = new Set<string>();
    if (tree) for (const e of tree.entries) {
      const parts = e.path.split("/");
      if (e.type === "dir") set.add(e.path);
      for (let i = 1; i < parts.length; i++) set.add(parts.slice(0, i).join("/"));
    }
    for (const op of repo.pending) {
      if (op.op === "mkdir") set.add(op.path);
      if (op.op === "write") { const parts = op.path.split("/"); for (let i = 1; i < parts.length; i++) set.add(parts.slice(0, i).join("/")); }
    }
    return [...set].sort();
  }, [tree, repo.pending]);
  const dirSet = useMemo(() => new Set(allDirs), [allDirs]);
  const treeFiles = useMemo(() => new Set((tree?.entries || []).filter((e) => e.type === "file").map((e) => e.path)), [tree]);

  useEffect(() => {
    if (tree && dir && !dirSet.has(dir)) setDir("");
  }, [tree, dir, dirSet]);

  const dirty = Boolean(editing && editing.content !== editing.original);

  /* ---------- guards for pending work ---------- */
  const existsAt = (path: string) => treeFiles.has(path) || dirSet.has(path);
  const prefixExists = (path: string) => [...treeFiles].some((p) => p.startsWith(path + "/")) || allDirs.some((d) => d.startsWith(path + "/"));
  const ancestorIsFile = (path: string) => { const parts = path.split("/"); for (let i = 1; i < parts.length; i++) if (treeFiles.has(parts.slice(0, i).join("/"))) return true; return false; };
  const pendingTouchesPath = (path: string) => repo.pending.some((op) => {
    if (op.op === "write" || op.op === "mkdir" || op.op === "delete") return op.path === path || op.path.startsWith(path + "/");
    return op.from === path || op.to === path || op.from.startsWith(path + "/") || op.to.startsWith(path + "/");
  });

  /* ---------- listing ---------- */
  const listing = useMemo<Item[]>(() => {
    const map = new Map<string, Item>();
    for (const e of tree?.entries || []) if (e.type === "file" && dirnameOf(e.path) === dir) map.set(e.path, { path: e.path, type: "file", size: e.size, sha: e.sha });
    for (const d of allDirs) if (d !== dir && dirnameOf(d) === dir) map.set(d, { path: d, type: "dir" });
    for (const op of repo.pending) {
      if (op.op === "write" && dirnameOf(op.path) === dir) {
        const cur = map.get(op.path);
        if (cur) cur.pending = true;
        else map.set(op.path, { path: op.path, type: "file", size: op.encoding === "utf8" ? new TextEncoder().encode(op.content).length : Math.floor(op.content.length * 0.75), virtual: true, pending: true });
      }
      if (op.op === "mkdir" && dirnameOf(op.path) === dir) {
        const cur = map.get(op.path);
        if (cur) cur.pending = true; else map.set(op.path, { path: op.path, type: "dir", virtual: true, pending: true });
      }
      if (op.op === "delete" && dirnameOf(op.path) === dir) { const cur = map.get(op.path); if (cur) cur.pendingDelete = true; }
    }
    return [...map.values()];
  }, [allDirs, dir, repo.pending, tree]);

  const searchQuery = query.trim().toLowerCase();
  const searchResults = useMemo<Item[]>(() => {
    if (!searchQuery) return [];
    const map = new Map<string, Item>();
    for (const e of tree?.entries || []) if (e.type === "file") map.set(e.path, { path: e.path, type: "file", size: e.size, sha: e.sha });
    for (const d of allDirs) map.set(d, { path: d, type: "dir" });
    for (const op of repo.pending) if (op.op === "write") { const cur = map.get(op.path); if (cur) cur.pending = true; else map.set(op.path, { path: op.path, type: "file", virtual: true, pending: true }); }
    for (const op of repo.pending) if (op.op === "mkdir" && !map.has(op.path)) map.set(op.path, { path: op.path, type: "dir", virtual: true, pending: true });
    return [...map.values()].filter((i) => i.path.toLowerCase().includes(searchQuery)).sort((a, b) => a.path.localeCompare(b.path)).slice(0, 250);
  }, [allDirs, repo.pending, searchQuery, tree]);

  const sortedListing = useMemo(() => {
    const arr = [...listing];
    if (sortBy === "size") arr.sort((a, b) => (a.type === b.type ? (b.size || 0) - (a.size || 0) || a.path.localeCompare(b.path) : a.type === "file" ? -1 : 1));
    else if (sortBy === "type") arr.sort((a, b) => (a.type === b.type ? (a.path.split(".").pop() || "").localeCompare(b.path.split(".").pop() || "") || a.path.localeCompare(b.path) : a.type === "dir" ? -1 : 1));
    else arr.sort((a, b) => (a.type === b.type ? a.path.localeCompare(b.path) : a.type === "dir" ? -1 : 1));
    return arr;
  }, [listing, sortBy]);
  const shown = searchQuery ? searchResults : sortedListing;
  const crumbs = dir ? dir.split("/") : [];

  /* ---------- editor ---------- */
  const confirmDiscard = () => !dirty || window.confirm("Discard the unsaved editor changes? Changes already saved to the pending queue are kept.");

  const openFile = async (path: string) => {
    if (!tree) return;
    if (!confirmDiscard()) return;
    if (repo.pending.some((op) => (op.op === "delete" && op.path === path) || ((op.op === "move" || op.op === "copy") && (op.from === path || op.to === path)))) {
      toast("err", "Commit or remove the pending operation that touches this file first."); return;
    }
    const pendingWrite = repo.pending.find((op) => op.op === "write" && op.path === path);
    setFileBusy(true); setBlocked(null);
    try {
      if (!treeFiles.has(path)) {
        if (pendingWrite && pendingWrite.op === "write") {
          if (pendingWrite.encoding !== "utf8") {
            toast("err", "This pending upload is binary. Commit it first, then preview or replace it from the Media library.");
            return;
          }
          setEditing({ path, content: pendingWrite.content, original: pendingWrite.content, sha: pendingWrite.expectedSha, isNew: true, source: "pending", size: 0, commitSha: tree.commitSha });
          return;
        }
        throw new Error("That file no longer exists in the reviewed tree.");
      }
      const f = await getRepoFile(path, tree.ref);
      if (f.text === null) {
        setEditing(null);
        setBlocked({ path, size: f.size, mime: f.mime, tooLarge: f.tooLarge });
        return;
      }
      const hasPending = pendingWrite && pendingWrite.op === "write" && pendingWrite.encoding === "utf8";
      const content = hasPending ? pendingWrite.content : f.text;
      setEditing({ path, content, original: content, sha: hasPending ? pendingWrite.expectedSha : f.sha, isNew: false, source: hasPending ? "pending" : "repo", size: f.size, commitSha: f.commitSha });
    } catch (e) { toast("err", errMsg(e)); setEditing(null); }
    finally { setFileBusy(false); }
  };

  const closeEditor = () => {
    if (!confirmDiscard()) return;
    setEditing(null); setBlocked(null);
  };

  const saveEditor = () => {
    if (!editing) return;
    const problem = pathProblem(editing.path);
    if (problem) { toast("err", problem); return; }
    if (editing.source === "pending" && editing.isNew && editing.content === editing.original) { toast("info", "This new file is already in the pending queue."); return; }
    if (editing.path.startsWith("src/data/") && editing.path.endsWith(".json")) {
      try { JSON.parse(editing.content); } catch (e) { toast("err", `Invalid JSON: ${e instanceof Error ? e.message : "parse failed"}`); return; }
    }
    if (editing.path.toLowerCase().endsWith(".svg")) {
      const msg = unsafeSvgMessage(editing.content); if (msg) { toast("err", msg); return; }
    }
    repo.queue([{ op: "write", path: editing.path, content: editing.content, encoding: "utf8", expectedSha: editing.isNew ? null : editing.sha, label: `${editing.isNew ? "Create" : "Edit"} ${editing.path}` }]);
    setEditing({ ...editing, original: editing.content });
    toast("ok", `${editing.path} is in the pending queue. Nothing is saved to GitHub until you commit.`);
  };

  const newFile = () => {
    if (!tree) return;
    if (!confirmDiscard()) return;
    const suggested = joinPath(dir, "new-file.txt");
    const raw = window.prompt("New file path (relative to the repository root):", suggested);
    if (raw === null) return;
    const path = cleanPath(raw); const problem = pathProblem(path); if (problem) { toast("err", problem); return; }
    if (existsAt(path) || prefixExists(path) || pendingTouchesPath(path)) { toast("err", `“${path}” already exists or is referenced by pending changes.`); return; }
    if (ancestorIsFile(path)) { toast("err", "An ancestor path is a file, so this file cannot be created beneath it."); return; }
    setEditing({ path, content: "", original: "", sha: null, isNew: true, source: "new", size: 0, commitSha: tree.commitSha });
    setQuery("");
  };

  const newFolder = () => {
    if (!tree) return;
    const raw = window.prompt("New folder path (relative to the repository root):", joinPath(dir, "new-folder"));
    if (raw === null) return;
    const path = cleanPath(raw); const problem = pathProblem(path); if (problem) { toast("err", problem); return; }
    if (treeFiles.has(path)) { toast("err", "A file already exists at that path."); return; }
    if (dirSet.has(path) || pendingTouchesPath(path)) { toast("info", `“${path}” already exists or is queued.`); return; }
    if (ancestorIsFile(path)) { toast("err", "An ancestor path is a file, so this folder cannot be created beneath it."); return; }
    repo.queue([{ op: "mkdir", path, label: `Create folder ${path}` }]);
    toast("ok", `Folder “${path}” queued. Git cannot store empty folders, so a .gitkeep placeholder is committed unless files are added to it in the same commit.`);
  };

  const moveOrCopy = (source: string, copy: boolean) => {
    if (!tree) return;
    if (!existsAt(source)) { toast("err", "That item is not in the reviewed tree. Commit pending changes first."); return; }
    if (pendingTouchesPath(source)) { toast("err", "Commit or remove pending changes touching this item first."); return; }
    const raw = window.prompt(copy ? "Copy to repository path:" : "Rename or move to repository path:", source);
    if (raw === null) return;
    const to = cleanPath(raw); const problem = pathProblem(to); if (problem) { toast("err", problem); return; }
    if (to === source) { toast("info", "The path is unchanged."); return; }
    const isDir = !treeFiles.has(source);
    if (isDir && to.startsWith(source + "/")) { toast("err", "A folder cannot be moved or copied inside itself."); return; }
    if (existsAt(to) || prefixExists(to) || pendingTouchesPath(to)) { toast("err", `Destination “${to}” already exists or is referenced by pending changes.`); return; }
    if (ancestorIsFile(to)) { toast("err", "The destination is beneath a file path, so it cannot be created."); return; }
    repo.queue([{ op: copy ? "copy" : "move", from: source, to, label: `${copy ? "Copy" : "Move"} ${source} → ${to}` }]);
    toast("ok", `${copy ? "Copy" : "Move"} queued. Nothing is written to GitHub until you review and commit.`);
    if (dir === source || dir.startsWith(source + "/")) setDir(copy ? dir : dirnameOf(source));
  };

  const deleteItem = (item: Item) => {
    if (!tree) return;
    if (item.virtual) { toast("info", "This is a pending item. Remove its entry from the pending list instead."); return; }
    if (pendingTouchesPath(item.path)) { toast("err", "Commit or remove pending changes that touch this item first."); return; }
    const isDir = item.type === "dir";
    const count = isDir ? (tree.entries.filter((e) => e.type === "file" && (e.path === item.path || e.path.startsWith(item.path + "/"))).length) : 1;
    const msg = isDir ? `Queue deletion of folder “${item.path}” and its ${count} file${count === 1 ? "" : "s"}? A backup snapshot will be created automatically before this commit.` : `Queue deletion of “${item.path}”? A backup snapshot will be created automatically before this commit.`;
    if (!window.confirm(msg)) return;
    repo.queue([{ op: "delete", path: item.path, recursive: isDir || undefined, expectedSha: isDir ? undefined : item.sha ?? undefined, label: `Delete ${item.path}${isDir ? ` (${count} files)` : ""}` }]);
    toast("ok", `Deletion queued. You must still review and commit; the delete is not live yet.${count > 25 ? " This bulk deletion needs a typed DELETE confirmation in the review dialog." : ""}`);
    if (dir === item.path || dir.startsWith(item.path + "/")) setDir(dirnameOf(item.path));
  };

  const removePending = (id: string) => { if (window.confirm("Remove this pending change? Nothing has been committed.")) { repo.removePending(id); if (editing && dirty === false) { /* keep editor open */ } } };

  const download = (path: string) => {
    const raw = buildRawUrl(repo.info, tree?.commitSha || "", path);
    if (!raw) { toast("err", "Direct downloads require a public repository view; this repository is marked private."); return; }
    window.open(raw, "_blank", "noopener,noreferrer");
    toast("info", "Opened the exact committed file on GitHub's raw host. Use your browser's Save command to keep a copy.");
  };

  const pullLatest = async () => {
    if (!confirmDiscard()) return;
    try { await repo.pullLatest(); setEditing(null); setBlocked(null); setDir(""); setQuery(""); toast("ok", "Branch tree refreshed from GitHub."); }
    catch (e) { toast("err", errMsg(e)); }
  };

  const switchBranch = async (next: string) => {
    if (!confirmDiscard() || (repo.pending.length && !window.confirm("Changing branches clears the pending queue (nothing has been committed). Continue?"))) return;
    repo.clearPending();
    try { await repo.changeBranch(next); setEditing(null); setBlocked(null); setDir(""); setQuery(""); toast("ok", `Switched to ${next}.`); }
    catch (e) { toast("err", errMsg(e)); }
  };

  /* ---------- history + backups ---------- */
  const openHistory = async (path: string) => {
    setHistoryOpen(true); setHistoryPath(path); setPreview(null); setHistoryError(""); setHistoryBusy(true);
    try { setHistory(await getRepoCommits(repo.branch, path, 30)); }
    catch (e) { setHistoryError(errMsg(e)); setHistory([]); }
    finally { setHistoryBusy(false); }
  };
  const viewVersion = async (c: RepoCommit) => {
    setPreview(null); setHistoryError(""); setHistoryBusy(true);
    try { const f = await getRepoFile(historyPath, c.sha); setPreview({ commit: c, text: f.text }); }
    catch (e) { setHistoryError(errMsg(e)); }
    finally { setHistoryBusy(false); }
  };
  const restoreVersion = async () => {
    if (!preview) return;
    if (preview.text === null) { toast("err", "That historical version is not editable text."); return; }
    setHistoryBusy(true);
    try {
      let current: Awaited<ReturnType<typeof getRepoFile>> | null = null;
      try { current = await getRepoFile(historyPath, repo.branch); } catch { current = null; }
      const content = preview.text;
      setEditing({ path: historyPath, content, original: content, sha: current && current.text !== null ? current.sha : null, isNew: !current, source: "restore", size: content.length, commitSha: tree?.commitSha || "" });
      setHistoryOpen(false);
      toast("info", "Historical version loaded into the editor as a draft. Save it to the pending queue and review before committing.");
    } catch (e) { toast("err", errMsg(e)); }
    finally { setHistoryBusy(false); }
  };
  const openBackups = async () => {
    setBackupOpen(true); setBackupBusy(true);
    try { setBackups(await getRepoBackups()); } catch (e) { toast("err", errMsg(e)); } finally { setBackupBusy(false); }
  };
  const manualBackup = async () => {
    setBackupBusy(true);
    try { const b = await createRepoBackup(repo.branch); toast("ok", `Snapshot ${b.name} created at ${b.sha.slice(0, 7)}.`); setBackups(await getRepoBackups()); }
    catch (e) { toast("err", errMsg(e)); } finally { setBackupBusy(false); }
  };

  const pendingPanel = repo.pending.length > 0 && (
    <div className="ac-pendingbox">
      <div className="ac-pendingbox-head"><b>Pending changes · {repo.pending.length}</b><span>Nothing below is on GitHub yet.</span><button type="button" className="ac-btn ac-btn-primary ac-btn-sm" onClick={onReview}>Review &amp; commit</button></div>
      <ul>
        {repo.pending.map((op) => (
          <li key={op.id}>
            <span className="ac-pill">{op.op === "write" ? "write" : op.op}</span>
            <code>{op.op === "move" || op.op === "copy" ? `${op.from} → ${op.to}` : op.path}</code>
            <button type="button" className="ac-btn ac-btn-xs ac-btn-ghost ac-btn-danger" onClick={() => removePending(op.id)}>Remove</button>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="ac-tab">
      <header className="ac-pagehead">
        <div>
          <p className="ac-eyebrow">Full repository · proboy315/prroboy</p>
          <h2>Repository file manager</h2>
          <p>Browse and edit the actual repository. Every save is a pending operation; one reviewed, atomic GitHub commit applies them. A stale base is rejected instead of overwriting newer work.</p>
        </div>
        <div className="ac-actions">
          <label className="ac-field ac-field-inline"><span>Branch</span>
            <select className="ac-input ac-input-sm" value={repo.branch} onChange={(e) => void switchBranch(e.target.value)} disabled={!repo.info?.configured || repo.treeLoading || !repo.branch}>
              {Array.from(new Set([repo.branch, ...(repo.info?.branches || [])].filter(Boolean))).map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </label>
          <button type="button" className="ac-btn" onClick={() => void pullLatest()} disabled={!repo.info?.configured || repo.treeLoading || repo.pending.length > 0} title={repo.pending.length ? "Commit or discard pending changes before pulling." : "Refresh the branch tree from GitHub"}>{repo.treeLoading ? "Pulling…" : "Pull latest"}</button>
          <button type="button" className="ac-btn ac-btn-primary" onClick={newFile} disabled={!repo.info?.configured || !tree}>New file</button>
          <button type="button" className="ac-btn" onClick={newFolder} disabled={!repo.info?.configured || !tree}>New folder</button>
          <button type="button" className="ac-btn" onClick={() => void openBackups()} disabled={!repo.info?.configured}>Backups</button>
        </div>
      </header>
      <p className="ac-hint">Binary/media uploads are handled by <b>Media library</b> so file types and destinations are validated separately. {repo.info?.defaultBranch ? `Default branch: ${repo.info.defaultBranch}.` : ""} {repo.branch ? `You are viewing ${repo.branch}.` : ""}</p>

      <RepoGate repo={repo}>
        <div className="ac-repolayout">
          <aside className="ac-card ac-tree" aria-label="Repository folders">
            <div className="ac-treehead"><b>Folders</b><span>{allDirs.length}</span></div>
            <button type="button" className={`ac-dirbtn ${dir === "" ? "active" : ""}`} onClick={() => { setDir(""); setQuery(""); }}><span className="ac-diricon" aria-hidden="true">▸</span> Repository root</button>
            <nav className="ac-dirtree">
              {allDirs.map((d) => {
                const depth = d.split("/").length - 1; const name = d.split("/").pop() || d;
                return <button type="button" key={d} title={d} className={`ac-dirbtn ac-dirdepth-${Math.min(depth, 5)} ${dir === d ? "active" : ""}`} onClick={() => { setDir(d); setQuery(""); }} aria-current={dir === d ? "true" : undefined}><span className="ac-diricon" aria-hidden="true">▸</span>{name}<em>{d}</em></button>;
              })}
            </nav>
            <p className="ac-treemeta">HEAD <span className="ac-mono">{tree?.commitSha.slice(0, 7)}</span>{tree?.truncated ? " · tree truncated by GitHub" : ""}</p>
          </aside>

          <section className="ac-card ac-explorer" aria-label="Repository files">
            {editing ? (
              <>
                <div className="ac-explorerhead">
                  <button type="button" className="ac-btn ac-btn-sm" onClick={closeEditor}>← Files</button>
                  <div className="ac-currentfile"><b>{editing.path}</b><span className="ac-meta">{editing.isNew ? "new file · not yet in the repository" : editing.source === "pending" ? "editing the queued version" : editing.source === "restore" ? "restore draft · based on the current file version" : "loaded from GitHub"} · blob {editing.source === "new" ? "new" : editing.sha?.slice(0, 7) || "new"}</span></div>
                  <div className="ac-actions">
                    {!editing.isNew && <button type="button" className="ac-btn ac-btn-sm" onClick={() => void openHistory(editing.path)}>History</button>}
                    {!editing.isNew && <button type="button" className="ac-btn ac-btn-sm" onClick={() => download(editing.path)}>Download</button>}
                  </div>
                </div>
                {editing.isNew && <div className="ac-alert ac-alert-info"><p>This file does not exist on the branch yet. Saving queues it as a new file; it becomes real only after the reviewed commit.</p></div>}
                {editing.source === "restore" && <div className="ac-alert ac-alert-warn"><p>You are restoring a previous Git version into a draft. Saving queues a normal write; the current file version is your conflict guard (expected SHA).</p></div>}
                <CodeEditor value={editing.content} onChange={(v) => setEditing((prev) => (prev ? { ...prev, content: v } : prev))} path={editing.path} ariaLabel={`Editing ${editing.path}`} />
                <div className="ac-editorfoot">
                  <p>CodeMirror find: <kbd>Ctrl/⌘+F</kbd>; use the search panel's Replace controls for find &amp; replace. JSON data files and SVG uploads are validated again on the server; JS/TS/TSX changes are not compiled server-side, so verify the host build after committing.</p>
                  <span className={`ac-pill ${dirty ? "ac-pill-warn" : "ac-pill-green"}`}>{dirty ? "Unsaved editor changes" : "Saved to pending queue"}</span>
                </div>
                <div className="ac-inline-actions">
                  <button type="button" className="ac-btn ac-btn-primary" onClick={saveEditor} disabled={!dirty}>Save to pending queue</button>
                  <button type="button" className="ac-btn" onClick={closeEditor}>Close editor</button>
                </div>
              </>
            ) : (
              <>
                <div className="ac-explorerhead">
                  <nav className="ac-breadcrumb" aria-label="Current folder">
                    <button type="button" onClick={() => { setDir(""); setQuery(""); }}>root</button>
                    {crumbs.map((c, i) => { const p = crumbs.slice(0, i + 1).join("/"); return <span key={p}><i>/</i><button type="button" onClick={() => { setDir(p); setQuery(""); }}>{c}</button></span>; })}
                  </nav>
                  <div className="ac-toolbar ac-toolbar-flush">
                    <label className="ac-search"><span className="sr-only">Search all files and folders</span><input className="ac-input ac-input-sm" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search files and folders in this branch…" /></label>
                    <label className="ac-field ac-field-inline"><span>Sort</span><select className="ac-input ac-input-sm" value={sortBy} onChange={(e) => setSortBy(e.target.value as SortKey)}><option value="name">Name</option><option value="size">Size</option><option value="type">Type</option></select></label>
                  </div>
                </div>
                {repo.pending.length > 0 && pendingPanel}
                {fileBusy && <div className="ac-empty"><span className="ac-spinner" aria-hidden="true" /> Loading file…</div>}
                {blocked && (
                  <div className="ac-alert ac-alert-info"><strong>Binary or large file</strong><p><code>{blocked.path}</code> · {SIZE(blocked.size)} · {blocked.mime}. {blocked.tooLarge ? "It is larger than the editor fetch limit." : "It is binary and cannot be edited as text."} Download it at the reviewed commit or replace it through the Media library.</p><div className="ac-actions"><button type="button" className="ac-btn ac-btn-sm" onClick={() => download(blocked.path)}>Download</button><button type="button" className="ac-btn ac-btn-sm" onClick={() => setBlocked(null)}>Close</button></div></div>
                )}
                {searchQuery && <p className="ac-hint">Search across the branch: {shown.length}{shown.length >= 250 ? "+" : ""} match{shown.length === 1 ? "" : "es"} for “{query}”. Folder matches open their directory; file matches open in the editor.</p>}
                {!searchQuery && <p className="ac-hint">{shown.length} item{shown.length === 1 ? "" : "s"} in {dir || "the repository root"}. Item sizes are Git blob sizes. Modified dates are shown per file in History, not in this directory listing.</p>}
                {shown.length === 0 ? <div className="ac-empty">This folder is empty or nothing matches.</div> : (
                  <div className="ac-tablewrap">
                    <table className="ac-table ac-files">
                      <thead><tr><th>Type</th><th>Name</th><th>Size</th><th>Actions</th></tr></thead>
                      <tbody>
                        {shown.map((item) => {
                          const isDir = item.type === "dir";
                          return (
                            <tr key={item.path} className={`${item.pendingDelete ? "ac-row-deleted" : ""} ${item.pending ? "ac-row-pending" : ""}`}>
                              <td><span className={`ac-pill ${isDir ? "ac-pill-blue" : "ac-pill-violet"}`}>{isDir ? "folder" : "file"}</span></td>
                              <td><button type="button" className="ac-filelink" onClick={() => { if (isDir) { if (!confirmDiscard()) return; setDir(item.path); setQuery(""); } else void openFile(item.path); }}><b>{item.path.split("/").pop()}</b><code>{item.path}</code></button>{item.virtual && <span className="ac-pill ac-pill-warn ac-ml">pending new</span>}{item.pendingDelete && <span className="ac-pill ac-pill-danger ac-ml">queued delete</span>}</td>
                              <td className="ac-mono">{isDir ? "—" : SIZE(item.size)}</td>
                              <td>
                                <div className="ac-rowactions">
                                  {isDir ? <button type="button" className="ac-btn ac-btn-xs ac-btn-ghost" onClick={() => { if (!confirmDiscard()) return; setDir(item.path); setQuery(""); }}>Open</button> : <button type="button" className="ac-btn ac-btn-xs ac-btn-ghost" onClick={() => void openFile(item.path)} disabled={fileBusy}>Edit</button>}
                                  {!isDir && !item.virtual && <button type="button" className="ac-btn ac-btn-xs ac-btn-ghost" onClick={() => void openHistory(item.path)}>History</button>}
                                  {!item.virtual && !isDir && <button type="button" className="ac-btn ac-btn-xs ac-btn-ghost" onClick={() => download(item.path)}>Download</button>}
                                  {!item.virtual && <button type="button" className="ac-btn ac-btn-xs ac-btn-ghost" onClick={() => moveOrCopy(item.path, false)} disabled={!!item.pending || !!item.pendingDelete}>Move</button>}
                                  {!item.virtual && <button type="button" className="ac-btn ac-btn-xs ac-btn-ghost" onClick={() => moveOrCopy(item.path, true)} disabled={!!item.pending || !!item.pendingDelete}>Copy</button>}
                                  {!item.virtual && <button type="button" className="ac-btn ac-btn-xs ac-btn-ghost ac-btn-danger" onClick={() => deleteItem(item)} disabled={!!item.pending || !!item.pendingDelete}>Delete</button>}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </RepoGate>

      {historyOpen && (
        <div className="ac-modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setHistoryOpen(false); }}>
          <div className="ac-modal ac-modal-wide" role="dialog" aria-modal="true" aria-label={`Version history for ${historyPath}`}>
            <div className="ac-modal-head"><div><h3>Version history</h3><p className="ac-mono ac-pathline">{historyPath}</p></div><button type="button" className="ac-iconbtn" onClick={() => setHistoryOpen(false)} aria-label="Close history">×</button></div>
            <div className="ac-modal-body">
              {historyBusy && !history.length ? <div className="ac-empty"><span className="ac-spinner" aria-hidden="true" /> Loading commits…</div> : null}
              {historyError && <div className="ac-alert ac-alert-error"><p>{historyError}</p></div>}
              {!historyBusy && history.length === 0 && !historyError && <p className="ac-muted">No commits touch this file yet.</p>}
              <div className="ac-historygrid">
                <ul className="ac-commitlist">
                  {history.map((c) => (
                    <li key={c.sha} className={preview?.commit.sha === c.sha ? "active" : ""}>
                      <button type="button" className="ac-commitmsg ac-linkbtn" onClick={() => void viewVersion(c)}>{c.message.split("\n")[0]}</button>
                      <span className="ac-meta">{c.authorName} · {timeAgo(c.date)} · <span className="ac-mono">{c.sha.slice(0, 7)}</span></span>
                      <div className="ac-actions"><button type="button" className="ac-btn ac-btn-xs ac-btn-ghost" onClick={() => void viewVersion(c)}>View</button><a className="ac-btn ac-btn-xs ac-btn-ghost" href={c.htmlUrl} target="_blank" rel="noopener noreferrer">GitHub</a></div>
                    </li>
                  ))}
                </ul>
                <div className="ac-historypreview">
                  {!preview ? <p className="ac-muted">Choose a commit to view the exact file content at that version. Restoring never rewrites history; it loads the old content into the editor so you can commit a new reviewed version.</p> : (
                    <>
                      <div className="ac-historypreviewhead"><b>{preview.commit.message.split("\n")[0]}</b><span className="ac-meta"><span className="ac-mono">{preview.commit.sha.slice(0, 7)}</span> · {fmtDate(preview.commit.date)}</span></div>
                      {preview.text === null ? <p className="ac-muted">This version is binary or too large to display here. Use the GitHub commit link on the left.</p> : <pre className="ac-codepreview" tabIndex={0}>{preview.text}</pre>}
                      <div className="ac-inline-actions"><button type="button" className="ac-btn ac-btn-primary ac-btn-sm" onClick={() => void restoreVersion()} disabled={historyBusy || preview.text === null}>Restore this version into the editor</button><button type="button" className="ac-btn ac-btn-sm" onClick={() => setPreview(null)}>Close preview</button></div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {backupOpen && (
        <div className="ac-modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setBackupOpen(false); }}>
          <div className="ac-modal" role="dialog" aria-modal="true" aria-label="Backup snapshots">
            <div className="ac-modal-head"><div><h3>Repository backups</h3><p>Immutable Git refs under <code>admin-backup/*</code>. They are never deleted automatically.</p></div><button type="button" className="ac-iconbtn" onClick={() => setBackupOpen(false)} aria-label="Close backups">×</button></div>
            <div className="ac-modal-body">
              <p className="ac-hint">Before any commit containing deletions or more than 8 changed files, the server creates a backup ref at the pre-commit head. A failed backup aborts that commit. Manual snapshots are independent and remain until you delete the ref on GitHub yourself.</p>
              <div className="ac-inline-actions"><button type="button" className="ac-btn ac-btn-primary ac-btn-sm" onClick={() => void manualBackup()} disabled={backupBusy}>{backupBusy ? "Working…" : `Back up ${repo.branch || "current branch"} now`}</button><button type="button" className="ac-btn ac-btn-sm" onClick={() => void openBackups()} disabled={backupBusy}>Refresh list</button></div>
              {backupBusy && backups.length === 0 ? <div className="ac-empty"><span className="ac-spinner" aria-hidden="true" /> Loading backups…</div> : backups.length === 0 ? <p className="ac-muted">No backup snapshots exist yet.</p> : (
                <div className="ac-tablewrap"><table className="ac-table"><thead><tr><th>Backup ref</th><th>Points at</th><th>Created</th><th /></tr></thead><tbody>{backups.map((b) => <tr key={b.name}><td><code>{b.name}</code></td><td className="ac-mono">{b.sha.slice(0, 7)}</td><td>{b.createdAt ? fmtDate(b.createdAt) : "—"}</td><td><a className="ac-btn ac-btn-xs ac-btn-ghost" href={b.htmlUrl} target="_blank" rel="noopener noreferrer">Open on GitHub</a></td></tr>)}</tbody></table></div>
              )}
              <p className="ac-footnote">Recovery: open a backup ref on GitHub, find the file version you want at that commit, then use Repository → History/Restore or your Git client to restore it. Nothing is auto-deleted.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
