import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildRawUrl, cleanPath, dirnameOf, extOf, fileToBase64, joinPath, mediaKind, pathProblem, officialAssetUrl,
  MEDIA_EXTENSIONS, unsafeSvgMessage, type MediaKind, type RepoTreeEntry,
} from "../../lib/githubApi";
import type { RepoWorkspace } from "../../lib/repoWorkspace";
import { RepoGate, type ToastFn } from "./ui";

type Props = { repo: RepoWorkspace; toast: ToastFn; onReview: () => void; onNavigate?: (tab: string) => void };
type QueueItem = { opId?: string; name: string; size: number; destination: string; previewUrl?: string; kind: MediaKind | null };

const KIND_LABEL: Record<string, string> = { all: "All media", image: "Images & logos", video: "Video", audio: "Audio", document: "Documents & PDFs" };
const fmtSize = (n?: number | null) => { const v = Number(n); if (!Number.isFinite(v) || v < 0) return "—"; if (v < 1024) return `${v} B`; if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`; return `${(v / (1024 * 1024)).toFixed(2)} MB`; };

export default function AdminMedia({ repo, toast, onReview, onNavigate }: Props) {
  const [kind, setKind] = useState<"all" | MediaKind>("all");
  const [query, setQuery] = useState("");
  const [folderFilter, setFolderFilter] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "size" | "type">("name");
  const [dest, setDest] = useState("public/images");
  const [dragOver, setDragOver] = useState(false);
  const [queueInfo, setQueueInfo] = useState<QueueItem[]>([]);
  const [preview, setPreview] = useState<{ entry: RepoTreeEntry; raw: string } | null>(null);
  const [replaceTarget, setReplaceTarget] = useState<RepoTreeEntry | null>(null);
  const [replaceBusy, setReplaceBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const replaceInput = useRef<HTMLInputElement | null>(null);
  const previewUrls = useRef<string[]>([]);
  useEffect(() => () => { for (const u of previewUrls.current) URL.revokeObjectURL(u); }, []);

  const tree = repo.tree;
  const media = useMemo(() => (tree?.entries || []).filter((e) => e.type === "file" && e.path.startsWith("public/") && mediaKind(e.path) !== null), [tree]);
  const dirs = useMemo(() => {
    const set = new Set<string>(["public/images", "public/videos", "public/assets", "public/documents"]);
    for (const e of tree?.entries || []) if (e.type === "dir" && (e.path === "public" || e.path.startsWith("public/"))) set.add(e.path);
    for (const d of ["public", "public/images", "public/videos", "public/assets", "public/documents"]) { const parts = d.split("/"); for (let i = 1; i <= parts.length; i++) set.add(parts.slice(0, i).join("/")); }
    for (const op of repo.pending) if (op.op === "mkdir" && op.path.startsWith("public/")) set.add(op.path);
    return [...set].filter((d) => d === "public" || d.startsWith("public/")).sort();
  }, [repo.pending, tree]);
  useEffect(() => { if (!dirs.includes(dest)) { const fallback = dirs.find((d) => d.startsWith("public/") && d !== "public") || "public"; setDest(fallback); } }, [dest, dirs]);

  const stats = useMemo(() => {
    const s = { image: { n: 0, b: 0 }, video: { n: 0, b: 0 }, audio: { n: 0, b: 0 }, document: { n: 0, b: 0 } };
    for (const m of media) { const k = mediaKind(m.path); if (k) { s[k].n++; s[k].b += Number(m.size || 0); } }
    return s;
  }, [media]);

  const folders = useMemo(() => {
    const set = new Set<string>();
    for (const m of media) set.add(dirnameOf(m.path) || "public");
    return [...set].sort();
  }, [media]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const arr = media.filter((m) => (kind === "all" || mediaKind(m.path) === kind) && (!folderFilter || dirnameOf(m.path) === folderFilter) && (!q || m.path.toLowerCase().includes(q)));
    if (sortBy === "size") arr.sort((a, b) => Number(b.size || 0) - Number(a.size || 0));
    else if (sortBy === "type") arr.sort((a, b) => extOf(a.path).localeCompare(extOf(b.path)) || a.path.localeCompare(b.path));
    else arr.sort((a, b) => a.path.localeCompare(b.path));
    return arr;
  }, [folderFilter, kind, media, query, sortBy]);

  const pendingUploads = repo.pending.filter((op) => op.op === "write" && op.upload === true);
  const pendingBytes = pendingUploads.reduce((n, op) => n + (op.op === "write" ? Math.floor(op.content.length * 0.75) : 0), 0);
  const budget = Number(repo.info?.maxUploadBytes || 0);
  // A render-synchronised accumulator closes the gap where several files are queued in one event
  // before React has re-rendered with the updated pending queue.
  const budgetUsedRef = useRef(0);
  budgetUsedRef.current = pendingBytes;
  useEffect(() => {
    if (!repo.lastCommit) return;
    setQueueInfo([]);
    for (const u of previewUrls.current) URL.revokeObjectURL(u);
    previewUrls.current = [];
  }, [repo.lastCommit?.sha]);
  const hasPendingFor = (path: string) => repo.pending.some((op) => op.op === "write" && op.path === path || op.op === "delete" && op.path === path || ((op.op === "move" || op.op === "copy") && (op.from === path || op.to === path)));

  const pushQueueInfo = (opPath: string, name: string, size: number, kindv: MediaKind | null, previewUrl?: string) => setQueueInfo((prev) => [...prev, { name, size, destination: dirnameOf(opPath), kind: kindv, previewUrl }]);

  const addUpload = async (file: File) => {
    if (!tree || !repo.info?.configured) return;
    const safeName = file.name.replace(/[\\/:*?"<>|]/g, "_").trim();
    if (!safeName) { toast("err", `“${file.name}” is not a safe file name.`); return; }
    const ext = extOf(safeName);
    if (!MEDIA_EXTENSIONS.has(ext)) { toast("err", `“${safeName}” is not an allowed media/document type. Source code belongs in Repository → New file.`); return; }
    const destination = cleanPath(dest);
    const destProblem = pathProblem(destination);
    if (destProblem || !destination.startsWith("public/")) { toast("err", "Upload destination must be a folder inside public/ (for example public/images)."); return; }
    if (!dirs.includes(destination)) {
      // Allow a new public/... folder by creating it (with .gitkeep) before the file in the same commit.
      const parts = destination.split("/"); const exists = dirs.some((d) => d === destination) || parts.some((_, i) => i > 0 && dirs.includes(parts.slice(0, i + 1).join("/")) && false);
      if (!exists) repo.queue([{ op: "mkdir", path: destination, label: `Create upload folder ${destination}` }]);
    }
    const path = joinPath(destination, safeName);
    const limit = budget || Number(repo.info?.maxUploadBytes || 0);
    if (file.size > limit) { toast("err", `${safeName} is ${fmtSize(file.size)}. The per-commit upload budget is ${fmtSize(limit)} because serverless hosts cap request bodies. Reduce ADMIN_MAX_UPLOAD_MB only if your host requires it; never exceed the host body limit.`); return; }
    if (repo.pending.some((op) => op.op === "write" && op.path === path) || budgetUsedRef.current + file.size > limit) {
      toast("err", `Uploading ${safeName} would exceed the pending upload budget (${fmtSize(Math.max(0, limit - budgetUsedRef.current))} remaining in this commit). Commit the queued uploads first, or choose a smaller file.`);
      return;
    }
    const existing = media.find((m) => m.path === path);
    if (existing && !window.confirm(`“${path}” already exists. Queue a replacement? The current blob (${existing.sha.slice(0, 7)}) is your conflict guard.`)) return;
    try {
      const content = await fileToBase64(file);
      if (ext === "svg") {
        const txt = await file.text(); const msg = unsafeSvgMessage(txt); if (msg) { toast("err", `${safeName}: ${msg}`); return; }
      }
      const previewUrl = file.type.startsWith("image/") || file.type.startsWith("video/") || file.type.startsWith("audio/") ? URL.createObjectURL(file) : undefined;
      if (previewUrl) previewUrls.current.push(previewUrl);
      repo.queue([{ op: "write", path, content, encoding: "base64", expectedSha: existing ? existing.sha : null, upload: true, label: `Upload ${path} (${fmtSize(file.size)})` }]);
      pushQueueInfo(path, safeName, file.size, mediaKind(path), previewUrl);
      budgetUsedRef.current += file.size;
      toast("ok", `${safeName} queued for ${destination}. It is not uploaded until you review and commit.`);
    } catch (e) { toast("err", e instanceof Error ? e.message : "The file could not be read."); }
  };

  const addFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    for (const f of list) await addUpload(f);
    if (fileInput.current) fileInput.current.value = "";
  };

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault(); setDragOver(false);
    if (e.dataTransfer?.files?.length) await addFiles(e.dataTransfer.files);
  };

  const copyUrl = async (path: string) => {
    const url = officialAssetUrl(path);
    if (!url) { toast("err", "Only files under public/ have a public asset URL."); return; }
    try { await navigator.clipboard.writeText(url); toast("ok", "Official asset URL copied. It resolves after this file exists in a deployed commit."); }
    catch { window.prompt("Copy this official asset URL:", url); }
  };

  const rawUrlFor = (path: string) => buildRawUrl(repo.info, tree?.commitSha || "", path);
  const canOpenPreview = (m: RepoTreeEntry) => { const k = mediaKind(m.path); return k === "image" || (k === "video" && /mp4|webm|mov|m4v|ogv/i.test(extOf(m.path))) || (k === "audio" && /mp3|wav|ogg|m4a|flac|aac/i.test(extOf(m.path))); };

  const deleteMedia = (m: RepoTreeEntry) => {
    if (hasPendingFor(m.path)) { toast("err", "Commit or remove pending changes for this file first."); return; }
    if (!window.confirm(`Queue deletion of “${m.path}”? A backup snapshot will be created automatically before the commit; nothing is deleted until you commit.`)) return;
    repo.queue([{ op: "delete", path: m.path, expectedSha: m.sha, label: `Delete media ${m.path}` }]);
    toast("ok", "Deletion queued. Review and commit to apply it.");
  };

  const renameMedia = (m: RepoTreeEntry) => {
    if (hasPendingFor(m.path)) { toast("err", "Commit or remove pending changes for this file first."); return; }
    const newName = window.prompt("New file name (same folder):", m.path.split("/").pop() || "");
    if (newName === null) return;
    const clean = cleanName(newName);
    if (!clean) { toast("err", "Enter a valid file name."); return; }
    const to = joinPath(dirnameOf(m.path), clean);
    if (to === m.path) return;
    if (treeFilesHas(to) || treeDirsHas(to)) { toast("err", `“${to}” already exists in this branch.`); return; }
    repo.queue([{ op: "move", from: m.path, to, label: `Rename ${m.path} → ${to}` }]);
    toast("ok", "Rename queued. Review and commit to apply it.");
  };

  const cleanName = (s: string) => s.replace(/[\\/:*?"<>|]/g, "_").trim();
  const treeFilesHas = (path: string) => (tree?.entries || []).some((e) => e.type === "file" && e.path === path);
  const treeDirsHas = (path: string) => (tree?.entries || []).some((e) => e.type === "dir" && e.path === path) || (tree?.entries || []).some((e) => e.path.startsWith(path + "/"));

  const replaceMedia = async (file: File) => {
    if (!replaceTarget) return;
    setReplaceBusy(true);
    try {
      await addUploadToExisting(replaceTarget, file);
    } finally { setReplaceBusy(false); if (replaceInput.current) replaceInput.current.value = ""; setReplaceTarget(null); }
  };

  const addUploadToExisting = async (target: RepoTreeEntry, file: File) => {
    const ext = extOf(file.name);
    if (!MEDIA_EXTENSIONS.has(ext) || extOf(target.path) !== ext) { toast("err", `Replacement must be an allowed file with the same extension (.${extOf(target.path)}).`); return; }
    const limit = budget || Number(repo.info?.maxUploadBytes || 0);
    if (file.size > limit || budgetUsedRef.current + file.size > limit) { toast("err", `Replacement exceeds the upload budget (${fmtSize(limit)} per commit; ${fmtSize(Math.max(0, limit - budgetUsedRef.current))} remaining). Commit or reduce queued uploads first.`); return; }
    if (hasPendingFor(target.path)) { toast("err", "This file already has a pending change. Commit or remove it first."); return; }
    try {
      if (ext === "svg") { const msg = unsafeSvgMessage(await file.text()); if (msg) { toast("err", msg); return; } }
      const content = await fileToBase64(file);
      repo.queue([{ op: "write", path: target.path, content, encoding: "base64", expectedSha: target.sha, upload: true, label: `Replace ${target.path} (${fmtSize(file.size)})` }]);
      budgetUsedRef.current += file.size;
      toast("ok", `Replacement for ${target.path} queued. Review and commit to apply it.`);
    } catch (e) { toast("err", e instanceof Error ? e.message : "Could not read the replacement file."); }
  };

  const total = media.length;
  const visible = filtered.length;

  return (
    <div className="ac-tab">
      <header className="ac-pagehead">
        <div><p className="ac-eyebrow">Media library · public/</p><h2>Upload and manage media</h2><p>Images, photographs, logos, SVG, video, audio, PDFs and documents under <code>public/</code>. Files are stored in the real GitHub repository through reviewed commits; asset URLs become live after deployment.</p></div>
        <div className="ac-actions">{repo.pending.length > 0 && <button type="button" className="ac-btn ac-btn-primary ac-btn-sm" onClick={onReview}>Review &amp; commit {repo.pending.length}</button>}</div>
      </header>

      <RepoGate repo={repo}>
        <div className="ac-statgrid ac-statgrid-4">
          {(["image", "video", "audio", "document"] as MediaKind[]).map((k) => <div className={`ac-stat ac-stat-${k}`} key={k}><p className="ac-stat-label">{KIND_LABEL[k]}</p><p className="ac-stat-value">{stats[k].n}</p><p className="ac-stat-hint">{fmtSize(stats[k].b)} in public/</p></div>)}
        </div>

        <section className="ac-card ac-uploader">
          <div className="ac-card-head"><div><h3>Upload files</h3><p>Drag and drop, or choose multiple files. Nothing is pushed until you review and commit. Max {repo.info?.maxUploadMb} MB per commit by configuration; serverless hosts also cap request bodies.</p></div></div>
          <div className="ac-uploadgrid">
            <label className="ac-field"><span>Exact destination folder</span>
              <input className="ac-input ac-mono" list="ac-media-destinations" value={dest} onChange={(e) => setDest(e.target.value)} placeholder="public/images" spellCheck={false} />
              <datalist id="ac-media-destinations">{(dirs.length ? dirs : ["public/images", "public/videos", "public/assets", "public/documents"]).map((d) => <option key={d} value={d} />)}</datalist>
              <em className="ac-fieldhint">Must be inside <code>public/</code>. Examples: public/images, public/videos, public/assets, public/documents. New folders are queued as mkdir operations automatically.</em>
            </label>
            <div className={`ac-dropzone ${dragOver ? "over" : ""}`} onDragOver={(e) => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)} onDrop={(e) => void onDrop(e)}>
              <b>Drop media or documents here</b>
              <span>Images · SVG · video · audio · PDF · docs (allowed extensions only)</span>
              <button type="button" className="ac-btn ac-btn-primary" onClick={() => fileInput.current?.click()}>Choose files</button>
              <input ref={fileInput} type="file" multiple accept={Array.from(MEDIA_EXTENSIONS).map((e) => `.${e}`).join(",")} className="sr-only" onChange={(e) => { if (e.target.files) void addFiles(e.target.files); }} aria-label="Choose files to upload" />
              <span className="ac-fieldhint">Pending upload budget: {fmtSize(pendingBytes)} / {fmtSize(budget)} in this commit</span>
            </div>
          </div>
          {queueInfo.length > 0 && (
            <div className="ac-queuelist">
              <b>Queued this session</b>
              <div className="ac-queueitems">
                {queueInfo.map((q, i) => (
                  <div className="ac-queueitem" key={`${q.name}-${i}`}>
                    {q.previewUrl && q.kind === "image" ? <img src={q.previewUrl} alt="" /> : q.previewUrl && q.kind === "video" ? <video src={q.previewUrl} muted /> : q.previewUrl && q.kind === "audio" ? <audio src={q.previewUrl} controls /> : <span className="ac-fileglyph">{q.kind ? q.kind.slice(0, 3) : "file"}</span>}
                    <span><b>{q.name}</b><em>{q.destination}/ · {fmtSize(q.size)}</em></span>
                  </div>
                ))}
              </div>
              <span className="ac-fieldhint">Queued uploads are not yet in the repository. Images/video/audio previews here come from the local file; after commit, use Preview in the library.</span>
            </div>
          )}
        </section>

        {repo.pending.length > 0 && (
          <div className="ac-pendingbox">
            <div className="ac-pendingbox-head"><b>Pending changes · {repo.pending.length}</b><span>Nothing is saved to GitHub until you commit.</span><button type="button" className="ac-btn ac-btn-primary ac-btn-sm" onClick={onReview}>Review &amp; commit</button></div>
            <ul>{repo.pending.map((op) => <li key={op.id}><span className="ac-pill">{op.op === "write" ? (op.upload ? "upload" : "write") : op.op}</span><code>{op.op === "move" || op.op === "copy" ? `${op.from} → ${op.to}` : op.path}</code><button type="button" className="ac-btn ac-btn-xs ac-btn-ghost ac-btn-danger" onClick={() => { if (window.confirm("Remove this pending change? Nothing has been committed.")) repo.removePending(op.id); }}>Remove</button></li>)}</ul>
          </div>
        )}

        <section className="ac-card">
          <div className="ac-card-head"><div><h3>Library</h3><p>{visible} of {total} public media file{total === 1 ? "" : "s"} shown. Filter, search and sort; previews are read from the reviewed commit on GitHub's raw host.</p></div>{onNavigate && <button type="button" className="ac-btn ac-btn-sm" onClick={() => onNavigate("repository")}>Open repository</button>}</div>
          <div className="ac-toolbar">
            <div className="ac-tabs ac-tabs-pills" role="tablist" aria-label="Media type filter">
              {(["all", "image", "video", "audio", "document"] as const).map((k) => <button type="button" role="tab" aria-selected={kind === k} key={k} className={`ac-tabpill ${kind === k ? "active" : ""}`} onClick={() => setKind(k)}>{KIND_LABEL[k]}</button>)}
            </div>
            <label className="ac-field ac-field-inline"><span>Folder</span><select className="ac-input ac-input-sm" value={folderFilter} onChange={(e) => setFolderFilter(e.target.value)}><option value="">All public folders</option>{folders.map((f) => <option key={f} value={f}>{f}</option>)}</select></label>
            <label className="ac-search"><span className="sr-only">Search media</span><input className="ac-input ac-input-sm" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search file name or path…" /></label>
            <label className="ac-field ac-field-inline"><span>Sort</span><select className="ac-input ac-input-sm" value={sortBy} onChange={(e) => setSortBy(e.target.value as "name" | "size" | "type")}><option value="name">Name</option><option value="size">Largest first</option><option value="type">Type</option></select></label>
          </div>
          {visible === 0 ? <div className="ac-empty">No media files match these filters.</div> : (
            <div className="ac-mediagrid">
              {filtered.map((m) => {
                const k = mediaKind(m.path); const raw = rawUrlFor(m.path); const url = officialAssetUrl(m.path); const pending = hasPendingFor(m.path);
                return (
                  <article className={`ac-mediacard ${pending ? "pending" : ""}`} key={m.path}>
                    <button type="button" className="ac-mediathumb" onClick={() => setPreview({ entry: m, raw })} disabled={!raw} aria-label={`Preview ${m.path}`} title="Preview">
                      {k === "image" && raw ? <img src={raw} alt="" loading="lazy" decoding="async" /> : k === "video" && raw && /mp4|webm|m4v|mov|ogv/i.test(extOf(m.path)) ? <video src={raw} muted preload="metadata" /> : <span className="ac-fileglyph ac-fileglyph-lg">{extOf(m.path).toUpperCase().slice(0, 4) || "FILE"}</span>}
                      <span className="ac-mediatype">{k}</span>
                    </button>
                    <div className="ac-mediabody">
                      <b title={m.path}>{m.path.split("/").pop()}</b>
                      <code title={m.path}>{m.path}</code>
                      <span className="ac-meta">{fmtSize(m.size)} · .{extOf(m.path)}</span>
                      <div className="ac-rowactions">
                        <button type="button" className="ac-btn ac-btn-xs ac-btn-ghost" onClick={() => setPreview({ entry: m, raw })} disabled={!canOpenPreview(m) && k !== "document"}>Preview</button>
                        <button type="button" className="ac-btn ac-btn-xs ac-btn-ghost" onClick={() => void copyUrl(m.path)}>Copy URL</button>
                        <button type="button" className="ac-btn ac-btn-xs ac-btn-ghost" onClick={() => { setReplaceTarget(m); replaceInput.current?.click(); }} disabled={pending}>Replace</button>
                        <button type="button" className="ac-btn ac-btn-xs ac-btn-ghost" onClick={() => renameMedia(m)} disabled={pending}>Rename</button>
                        <button type="button" className="ac-btn ac-btn-xs ac-btn-ghost ac-btn-danger" onClick={() => deleteMedia(m)} disabled={pending}>Delete</button>
                      </div>
                      {url && <span className="ac-asseturl" title={url}>{url}</span>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          <input ref={replaceInput} type="file" className="sr-only" accept={replaceTarget ? `.${extOf(replaceTarget.path)}` : undefined} onChange={(e) => { const f = e.target.files?.[0]; if (f) void replaceMedia(f); }} aria-label="Choose replacement file" />
          {replaceTarget && <p className="ac-hint">Replacing <code>{replaceTarget.path}</code>. Choose a file with the same extension; nothing is committed until review.{replaceBusy ? " Processing…" : ""}</p>}
          <p className="ac-footnote">Asset URLs use the official domain <code>https://shahan.is-a.dev</code> and resolve once the commit is deployed. Raw previews use the exact reviewed commit; if the repository is private, previews/downloads require the GitHub App session. Existing files beyond the editor fetch limit are still listed with their size and can be replaced, downloaded or deleted.</p>
        </section>
      </RepoGate>

      {preview && (
        <div className="ac-modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setPreview(null); }}>
          <div className="ac-modal ac-modal-wide" role="dialog" aria-modal="true" aria-label={`Preview ${preview.entry.path}`}>
            <div className="ac-modal-head"><div><h3>Asset preview</h3><p className="ac-mono ac-pathline">{preview.entry.path} · {fmtSize(preview.entry.size)}</p></div><button type="button" className="ac-iconbtn" onClick={() => setPreview(null)} aria-label="Close preview">×</button></div>
            <div className="ac-modal-body">
              <div className="ac-previewstage">
                {mediaKind(preview.entry.path) === "image" && preview.raw ? <img src={preview.raw} alt={preview.entry.path} /> : null}
                {mediaKind(preview.entry.path) === "video" && preview.raw ? <video src={preview.raw} controls preload="metadata" /> : null}
                {mediaKind(preview.entry.path) === "audio" && preview.raw ? <audio src={preview.raw} controls preload="metadata" /> : null}
                {mediaKind(preview.entry.path) === "document" && preview.raw ? <iframe src={preview.raw} title={`Document preview: ${preview.entry.path}`} className="ac-docframe" /> : null}
              </div>
              {!preview.raw && <div className="ac-alert ac-alert-warn"><p>This preview requires a public repository raw URL. The file is still listed because the GitHub tree is available through the owner session.</p></div>}
              <div className="ac-inline-actions">
                <button type="button" className="ac-btn ac-btn-primary ac-btn-sm" onClick={() => void copyUrl(preview.entry.path)}>Copy official asset URL</button>
                {preview.raw && <a className="ac-btn ac-btn-sm" href={preview.raw} target="_blank" rel="noopener noreferrer">Open raw file</a>}
                {preview.raw && <a className="ac-btn ac-btn-sm" href={preview.raw} download={preview.entry.path.split("/").pop()} target="_blank" rel="noopener noreferrer">Download</a>}
                <button type="button" className="ac-btn ac-btn-sm" onClick={() => setPreview(null)}>Close</button>
              </div>
              <p className="ac-footnote">Raw preview is served from <code>raw.githubusercontent.com</code> at commit <span className="ac-mono">{tree?.commitSha.slice(0, 7)}</span>. The official asset URL is {officialAssetUrl(preview.entry.path) || "only available for public/ files"}.</p>
            </div>
          </div>
        </div>
      )}
      {queueInfo.length > 0 && <span className="sr-only" aria-live="polite">Queued uploads: {queueInfo.map((q) => q.name).join(", ")}</span>}
    </div>
  );
}
