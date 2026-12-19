import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icon from "../Icon";
import {
  adminErrorText,
  basenameOf,
  commitChanges,
  dirnameOf,
  isImagePath,
  joinRepoPath,
  loadFileContent,
  normalizeRepoPath,
  type CommitOp,
  type CommitResult,
  type GitHubSnapshot,
  type GitHubTreeFile,
  type StoredConnection,
} from "../../lib/githubAdmin";
import {
  btnGhost,
  btnPrimary,
  btnSubtle,
  cardClass,
  formatBytes,
  iconButton,
  inputClass,
  labelClass,
  modalBackdrop,
  modalClass,
} from "./ui";

type Props = {
  token: string;
  connection: StoredConnection;
  snapshot: GitHubSnapshot;
  refresh: () => Promise<GitHubSnapshot>;
};

type Item = { path: string; type: "dir" | "file"; size?: number };
type EditorState = {
  path: string;
  text: string;
  original: string;
  sha: string;
  size: number;
  binary: boolean;
  image: boolean;
  mime: string;
  base64: string | null;
  tooLarge: boolean;
  commitMessage: string;
};
type Flash = { kind: "ok" | "err" | "info"; message: string; url?: string };
type ModalKind = "new-file" | "new-folder" | "delete" | "copy" | "move" | "rename";
type ModalState = { kind: ModalKind; targets: string[]; value: string; confirmed: boolean };

function validateEditorText(path: string, text: string): void {
  if (text.includes("\u0000")) throw new Error("The editor content contains a NUL character. This looks like a binary file.");
  const name = basenameOf(path).toLowerCase();
  const strictJson = (path.startsWith("src/data/") && path.endsWith(".json")) || name === "package.json" || name === "package-lock.json";
  if (strictJson) {
    try {
      JSON.parse(text);
    } catch (error) {
      throw new Error(`Invalid JSON: ${error instanceof Error ? error.message : "could not parse"}. Fix it before pushing.`);
    }
  }
}

function GitHubLink({ children, href }: { children: React.ReactNode; href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-300 underline decoration-red-400/30 underline-offset-4 transition hover:text-red-200"
    >
      {children}
      <Icon name="external" className="h-3.5 w-3.5" />
    </a>
  );
}

export default function FileManager({ token, connection, snapshot, refresh }: Props) {
  const [dir, setDir] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [modalBusy, setModalBusy] = useState(false);
  const [modalError, setModalError] = useState("");
  const selectAllRef = useRef<HTMLInputElement | null>(null);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  const filesByPath = useMemo(() => new Map(snapshot.entries.map((entry) => [entry.path, entry] as const)), [snapshot.entries]);

  const allDirs = useMemo(() => {
    const dirs = new Set<string>();
    for (const entry of snapshot.entries) {
      const parts = entry.path.split("/");
      for (let i = 1; i < parts.length; i += 1) dirs.add(parts.slice(0, i).join("/"));
    }
    return dirs;
  }, [snapshot.entries]);

  useEffect(() => {
    if (dir && !allDirs.has(dir)) setDir("");
  }, [dir, allDirs]);

  useEffect(() => {
    setSelected(new Set());
  }, [dir, query, snapshot.headSha]);

  // An open editor is closed if a refresh shows that its file was removed. Unsaved drafts are
  // protected before every destructive action, so this only closes clean editors.
  useEffect(() => {
    if (editor && !filesByPath.has(editor.path)) setEditor(null);
  }, [editor, filesByPath]);

  const directFiles = useMemo(
    () => snapshot.entries.filter((entry) => dirnameOf(entry.path) === dir).sort((a, b) => a.path.localeCompare(b.path)),
    [snapshot.entries, dir],
  );

  const subDirs = useMemo(() => {
    const dirs = new Set<string>();
    for (const entry of snapshot.entries) {
      const parent = dirnameOf(entry.path);
      if (!parent) continue;
      if (!dir) {
        dirs.add(parent.split("/")[0]);
      } else if (parent === dir) {
        // A file directly inside the current folder has no child folder to add.
        continue;
      } else if (parent.startsWith(`${dir}/`)) {
        const rest = parent.slice(dir.length + 1);
        const first = rest.split("/")[0];
        if (first) dirs.add(`${dir}/${first}`);
      }
    }
    return [...dirs].sort((a, b) => a.localeCompare(b));
  }, [snapshot.entries, dir]);

  const listing = useMemo<Item[]>(
    () => [
      ...subDirs.map((path) => ({ path, type: "dir" as const })),
      ...directFiles.map((entry) => ({ path: entry.path, type: "file" as const, size: entry.size })),
    ],
    [subDirs, directFiles],
  );

  const searchQuery = query.trim().toLowerCase();
  const searchResults = useMemo<Item[]>(() => {
    if (!searchQuery) return [];
    return snapshot.entries
      .filter((entry) => entry.path.toLowerCase().includes(searchQuery))
      .sort((a, b) => a.path.localeCompare(b.path))
      .map((entry) => ({ path: entry.path, type: "file" as const, size: entry.size }));
  }, [searchQuery, snapshot.entries]);

  const shown = searchQuery ? searchResults : listing;
  const chosenPaths = useMemo(() => shown.filter((item) => selected.has(item.path)).map((item) => item.path), [selected, shown]);
  const allSelected = shown.length > 0 && chosenPaths.length === shown.length;
  const dirty = Boolean(editor && !editor.binary && editor.text !== editor.original);

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = chosenPaths.length > 0 && chosenPaths.length < shown.length;
  }, [chosenPaths.length, shown.length]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  useEffect(() => {
    if (!modal) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !modalBusy) closeModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const githubBlobUrl = useCallback(
    (path: string) =>
      `https://github.com/${connection.owner}/${connection.repo}/blob/${connection.branch
        .split("/")
        .map(encodeURIComponent)
        .join("/")}/${path.split("/").map(encodeURIComponent).join("/")}`,
    [connection],
  );

  const buildEditor = useCallback(
    async (entry: GitHubTreeFile): Promise<EditorState> => {
      const content = await loadFileContent(token, connection, entry);
      return {
        path: entry.path,
        text: content.text ?? "",
        original: content.text ?? "",
        sha: content.sha,
        size: content.size,
        binary: content.binary,
        image: content.image,
        mime: content.mime,
        base64: content.base64,
        tooLarge: content.tooLarge,
        commitMessage: `Update ${entry.path}`,
      };
    },
    [token, connection],
  );

  const toggleSelection = (path: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const toggleAll = () => {
    setSelected(allSelected ? new Set() : new Set(shown.map((item) => item.path)));
  };

  const openFile = async (path: string) => {
    if (editor && dirty && !window.confirm("Discard the unsaved changes in the editor?")) return;
    const entry = filesByPath.get(path);
    if (!entry) {
      setFlash({ kind: "err", message: "That file is not in the loaded tree. Refresh the file list and try again." });
      return;
    }
    setLoadingFile(true);
    setFlash(null);
    try {
      setEditor(await buildEditor(entry));
    } catch (error) {
      setFlash({ kind: "err", message: adminErrorText(error) });
    } finally {
      setLoadingFile(false);
    }
  };

  const closeEditor = () => {
    if (dirty && !window.confirm("Discard the unsaved changes in the editor?")) return;
    setEditor(null);
    setFlash(null);
  };

  const refreshList = async (announce = true) => {
    if (busy) return;
    setBusy(true);
    try {
      await refresh();
      if (announce) setFlash({ kind: "ok", message: "File list refreshed from the latest commit on GitHub." });
    } catch (error) {
      setFlash({ kind: "err", message: adminErrorText(error) });
    } finally {
      setBusy(false);
    }
  };

  const saveEditor = async () => {
    if (!editor || editor.binary || editor.tooLarge || busy) return;
    if (editor.text === editor.original) return;
    const current = filesByPath.get(editor.path);
    setBusy(true);
    setFlash(null);
    try {
      if (!current) throw new Error("This file no longer exists in the loaded tree. Refresh and add it again.");
      if (current.sha !== editor.sha) {
        throw new Error("This file changed on GitHub since it was opened. Refresh the file list and merge your edit before saving.");
      }
      validateEditorText(editor.path, editor.text);
      const message = editor.commitMessage.trim() || `Update ${editor.path}`;
      const result = await commitChanges(token, connection, snapshot, message, [
        { op: "write", path: editor.path, content: editor.text },
      ]);
      let next: GitHubSnapshot | null = null;
      try {
        next = await refresh();
      } catch {
        next = null;
      }
      const nextEntry = next?.entries.find((entry) => entry.path === editor.path);
      setEditor((prev) =>
        prev && prev.path === editor.path
          ? {
              ...prev,
              original: prev.text,
              sha: nextEntry?.sha ?? prev.sha,
              size: nextEntry?.size ?? new TextEncoder().encode(prev.text).length,
            }
          : prev,
      );
      setFlash({
        kind: "ok",
        message: next
          ? `Saved and pushed to ${connection.owner}/${connection.repo}@${connection.branch}.`
          : "The commit was pushed, but the file list could not refresh. Refresh the list before editing again.",
        url: result.htmlUrl,
      });
    } catch (error) {
      setFlash({ kind: "err", message: adminErrorText(error) });
    } finally {
      setBusy(false);
    }
  };

  const touchesDraft = (targets: string[]) =>
    Boolean(editor && dirty && targets.some((target) => editor.path === target || editor.path.startsWith(`${target}/`)));

  const openDelete = () => {
    if (!chosenPaths.length) return;
    if (touchesDraft(chosenPaths)) {
      setFlash({ kind: "err", message: "Save or discard the open editor before deleting a file it touches." });
      return;
    }
    setModalError("");
    setModal({ kind: "delete", targets: chosenPaths, value: "", confirmed: false });
  };

  const openTransfer = (mode: "copy" | "move" | "rename") => {
    if (!chosenPaths.length) return;
    if (mode === "rename" && chosenPaths.length !== 1) return;
    if ((mode === "move" || mode === "rename") && touchesDraft(chosenPaths)) {
      setFlash({ kind: "err", message: "Save or discard the open editor before moving or renaming a file it touches." });
      return;
    }
    setModalError("");
    let value = "";
    if (mode === "rename") value = chosenPaths[0];
    else if (mode === "copy" && chosenPaths.length === 1) value = `${chosenPaths[0]}.copy`;
    setModal({ kind: mode, targets: chosenPaths, value, confirmed: false });
  };

  const openCreate = (kind: "new-file" | "new-folder") => {
    setModalError("");
    const prefix = dir ? `${dir}/` : "";
    setModal({ kind, targets: [], value: `${prefix}${kind === "new-file" ? "untitled.txt" : "new-folder"}`, confirmed: false });
  };

  const closeModal = () => {
    if (modalBusy) return;
    setModal(null);
    setModalError("");
  };

  const runCommit = async (message: string, ops: CommitOp[]): Promise<{ result: CommitResult; next: GitHubSnapshot | null }> => {
    const result = await commitChanges(token, connection, snapshot, message, ops);
    let next: GitHubSnapshot | null = null;
    try {
      next = await refresh();
    } catch {
      next = null;
    }
    return { result, next };
  };

  const submitModal = async () => {
    if (!modal || modalBusy) return;
    setModalBusy(true);
    setModalError("");
    try {
      const targets = modal.targets;
      let ops: CommitOp[] = [];
      let message = "";
      let destinationInfo = "";
      let newFilePath: string | null = null;
      let newFolderPath: string | null = null;
      let touchedForMove: string[] = [];

      if (modal.kind === "new-file") {
        const path = normalizeRepoPath(modal.value);
        if (filesByPath.has(path)) throw new Error(`A file already exists at "${path}". Choose another path.`);
        if (allDirs.has(path)) throw new Error(`"${path}" is a folder. Use a path inside that folder or another name.`);
        ops = [{ op: "write", path, content: "" }];
        message = `Create ${path}`;
        newFilePath = path;
      } else if (modal.kind === "new-folder") {
        const folder = normalizeRepoPath(modal.value);
        if (filesByPath.has(folder)) throw new Error(`"${folder}" is an existing file. Choose another folder name.`);
        if (allDirs.has(folder)) throw new Error(`The folder "${folder}" already exists.`);
        ops = [{ op: "write", path: `${folder}/.gitkeep`, content: "" }];
        message = `Create folder ${folder}`;
        newFolderPath = folder;
      } else if (modal.kind === "delete") {
        for (const target of targets) {
          const count = snapshot.entries.filter((entry) => entry.path === target || entry.path.startsWith(`${target}/`)).length;
          if (count === 0) throw new Error(`Nothing exists at "${target}" any more. Refresh the file list.`);
        }
        ops = targets.map((target) => ({ op: "delete", path: target }));
        message = targets.length === 1 ? `Delete ${targets[0]}` : `Delete ${targets.length} items`;
      } else {
        if (!modal.value.trim()) throw new Error("Enter a destination path.");
        const destination = normalizeRepoPath(modal.value);
        const many = targets.length > 1;

        if (many) {
          ops = targets.map((target) => ({
            op: modal.kind === "copy" ? "copy" : "move",
            from: target,
            to: joinRepoPath(destination, basenameOf(target)),
          }));
          destinationInfo = destination;
        } else {
          const target = targets[0];
          let to = destination;
          const typed = modal.value.trim();
          const destinationIsDir = typed.endsWith("/") || allDirs.has(destination);
          if (filesByPath.has(target) && destinationIsDir) to = joinRepoPath(destination, basenameOf(target));
          ops = [{ op: modal.kind === "copy" ? "copy" : "move", from: target, to }];
          destinationInfo = to;
        }

        if (modal.kind === "copy") {
          message = many ? `Copy ${targets.length} items to ${destinationInfo}` : `Copy ${targets[0]} to ${destinationInfo}`;
        } else if (modal.kind === "move") {
          message = many ? `Move ${targets.length} items to ${destinationInfo}` : `Move ${targets[0]} to ${destinationInfo}`;
          touchedForMove = targets;
        } else {
          message = `Rename ${targets[0]} to ${destinationInfo}`;
          touchedForMove = targets;
        }
      }

      const { result, next } = await runCommit(message, ops);

      if (modal.kind === "new-file" && next && newFilePath) {
        const entry = next.entries.find((item) => item.path === newFilePath);
        if (entry) {
          setDir(dirnameOf(newFilePath));
          setQuery("");
          setEditor(await buildEditor(entry));
          setFlash({ kind: "ok", message: `Created and pushed ${newFilePath}.`, url: result.htmlUrl });
        }
      } else if (modal.kind === "new-folder" && next && newFolderPath) {
        setDir(newFolderPath);
        setQuery("");
        setFlash({
          kind: "ok",
          message: `Created folder ${newFolderPath} with a .gitkeep file. Git tracks folders through their files.`,
          url: result.htmlUrl,
        });
      } else {
        if ((modal.kind === "delete" || modal.kind === "move" || modal.kind === "rename") && editor) {
          const affected = modal.kind === "delete" ? targets : touchedForMove;
          if (affected.some((target) => editor.path === target || editor.path.startsWith(`${target}/`))) setEditor(null);
        }
        setFlash({
          kind: "ok",
          message: next
            ? `Pushed "${message}" to ${connection.owner}/${connection.repo}@${connection.branch}.`
            : "The commit was pushed, but the file list could not refresh. Refresh the file list now.",
          url: result.htmlUrl,
        });
      }
      setModal(null);
      setSelected(new Set());
    } catch (error) {
      setModalError(adminErrorText(error));
    } finally {
      setModalBusy(false);
    }
  };

  const onEditorKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      void saveEditor();
      return;
    }
    if (event.key === "Tab" && !event.shiftKey) {
      event.preventDefault();
      const target = event.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      setEditor((prev) => (prev ? { ...prev, text: `${prev.text.slice(0, start)}  ${prev.text.slice(end)}` } : prev));
      requestAnimationFrame(() => {
        editorRef.current?.setSelectionRange(start + 2, start + 2);
      });
    }
  };

  /* ------------------------------------------------------------------ modal copy */

  let modalTitle = "";
  let modalFieldLabel = "";
  let modalHint = "";
  if (modal) {
    if (modal.kind === "new-file") {
      modalTitle = "New file";
      modalFieldLabel = "File path (full path inside the repository)";
      modalHint = "This creates the file on GitHub. To create a folder, put a slash in the path (for example src/data/notes.md); the folder appears with the file.";
    } else if (modal.kind === "new-folder") {
      modalTitle = "New folder";
      modalFieldLabel = "Folder path (full path inside the repository)";
      modalHint = "Git stores folders through files, so this adds a small .gitkeep placeholder inside the folder. You can delete that file later.";
    } else if (modal.kind === "delete") {
      modalTitle = "Delete from GitHub";
      const count = snapshot.entries.filter((entry) => modal.targets.some((target) => entry.path === target || entry.path.startsWith(`${target}/`))).length;
      modalHint = `${count} file${count === 1 ? "" : "s"} will be removed in one commit on ${connection.branch}. Git history keeps earlier commits, so a deleted file can be restored from GitHub.`;
    } else if (modal.kind === "copy") {
      modalTitle = "Copy items";
      modalFieldLabel = modal.targets.length > 1 ? "Destination folder (each item keeps its name)" : "Destination path";
      modalHint =
        modal.targets.length > 1
          ? "Every selected item is copied into this folder with its current name. The destination must not already contain those names."
          : "For a single file, type a full destination path (for example src/data/copy.md). If you type a folder ending in /, the current file name is kept.";
    } else if (modal.kind === "move") {
      modalTitle = "Move / rename items";
      modalFieldLabel = modal.targets.length > 1 ? "Destination folder (each item keeps its name)" : "Destination path";
      modalHint =
        modal.targets.length > 1
          ? "Each selected item is moved into this folder with its current name. The destination must be free."
          : "This is a rename or a move: type the full new path (for example src/components/new-name.tsx).";
    } else {
      modalTitle = "Rename item";
      modalFieldLabel = "New path (full path inside the repository)";
      modalHint = "Edit the path to rename the item, or point it at another folder to move it at the same time.";
    }
  }

  const modalCount = modal ? snapshot.entries.filter((entry) => modal.targets.some((target) => entry.path === target || entry.path.startsWith(`${target}/`))).length : 0;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-3xl leading-none tracking-[0.03em] text-white">Repository files</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/45">
            Browse, edit and manage every tracked file on <span className="font-medium text-white/70">{connection.branch}</span>. Every save and file operation becomes one real Git commit.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[11px] text-white/50">
            <Icon name="branch" className="h-3.5 w-3.5" />
            {snapshot.branch} · {snapshot.headSha.slice(0, 7)}
          </span>
          <button type="button" className={`${btnGhost} px-3 py-2 text-xs`} onClick={() => void refreshList()} disabled={busy}>
            <Icon name="refresh" className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {flash && (
        <div
          role={flash.kind === "err" ? "alert" : "status"}
          className={`mt-4 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            flash.kind === "ok"
              ? "border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-100"
              : flash.kind === "err"
                ? "border-red-400/25 bg-red-500/[0.08] text-red-100"
                : "border-white/10 bg-white/[0.04] text-white/70"
          }`}
        >
          <div className="flex min-w-0 items-start gap-2.5">
            <Icon name={flash.kind === "ok" ? "check" : flash.kind === "err" ? "close" : "help"} className="mt-0.5 h-4 w-4 flex-none" />
            <p className="min-w-0 break-words leading-relaxed">
              {flash.message}{" "}
              {flash.url && (
                <a href={flash.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4 hover:text-white">
                  View commit on GitHub
                </a>
              )}
            </p>
          </div>
          <button type="button" className="flex-none text-white/40 transition hover:text-white" onClick={() => setFlash(null)} aria-label="Dismiss message">
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="mt-4 grid gap-4 xl:h-[calc(100vh-230px)] xl:min-h-[620px] xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        {/* ---------------------------------------------------------- file list */}
        <section className={`${cardClass} flex h-[62vh] min-h-[420px] flex-col overflow-hidden xl:h-auto xl:min-h-0`} aria-label="Repository files">
          <div className="border-b border-white/[0.07] p-3">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={`${btnGhost} px-3 py-2 text-xs`} onClick={() => openCreate("new-file")} disabled={busy}>
                <Icon name="plus" className="h-3.5 w-3.5" /> New file
              </button>
              <button type="button" className={`${btnGhost} px-3 py-2 text-xs`} onClick={() => openCreate("new-folder")} disabled={busy}>
                <Icon name="folderPlus" className="h-3.5 w-3.5" /> New folder
              </button>
            </div>

            <div className="relative mt-3">
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search files by path..."
                aria-label="Search repository files by path"
                className="w-full rounded-xl border border-white/10 bg-black/35 py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-white/25 outline-none transition focus:border-red-400/60 focus:ring-2 focus:ring-red-500/10"
              />
            </div>

            {!searchQuery && (
              <div className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-1 text-[11px] text-white/40">
                <button type="button" onClick={() => setDir("")} className={`rounded px-1.5 py-1 transition hover:bg-white/[0.06] hover:text-white ${dir ? "" : "text-white/75"}`}>
                  All files
                </button>
                {dir
                  ? dir.split("/").map((segment, index, parts) => {
                      const path = parts.slice(0, index + 1).join("/");
                      const last = index === parts.length - 1;
                      return (
                        <span key={path} className="inline-flex items-center gap-1">
                          <span aria-hidden="true" className="text-white/20">/</span>
                          {last ? (
                            <span className="px-1.5 py-1 text-white/75" aria-current="page">{segment}</span>
                          ) : (
                            <button type="button" onClick={() => setDir(path)} className="rounded px-1.5 py-1 transition hover:bg-white/[0.06] hover:text-white">
                              {segment}
                            </button>
                          )}
                        </span>
                      );
                    })
                  : null}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-2 border-t border-white/[0.06] pt-3">
              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-white/40">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  className="h-3.5 w-3.5 accent-red-500"
                  checked={allSelected}
                  onChange={toggleAll}
                  disabled={shown.length === 0}
                  aria-label="Select all visible items"
                />
                Select all
              </label>
              <span className="text-[11px] text-white/25">{chosenPaths.length ? `${chosenPaths.length} selected` : "Nothing selected"}</span>
              <span className="ml-auto flex flex-wrap items-center gap-1.5">
                <button type="button" className={btnSubtle} onClick={() => openTransfer("copy")} disabled={busy || chosenPaths.length === 0}>
                  <Icon name="copy" className="h-3.5 w-3.5" /> Copy
                </button>
                <button type="button" className={btnSubtle} onClick={() => openTransfer("move")} disabled={busy || chosenPaths.length === 0}>
                  <Icon name="arrow" className="h-3.5 w-3.5" /> Move
                </button>
                <button type="button" className={btnSubtle} onClick={() => openTransfer("rename")} disabled={busy || chosenPaths.length !== 1}>
                  <Icon name="edit" className="h-3.5 w-3.5" /> Rename
                </button>
                <button type="button" className={`${btnSubtle} text-red-300 hover:text-red-200`} onClick={openDelete} disabled={busy || chosenPaths.length === 0}>
                  <Icon name="trash" className="h-3.5 w-3.5" /> Delete
                </button>
              </span>
            </div>
          </div>

          {searchQuery && (
            <p className="border-b border-white/[0.06] px-4 py-2 text-[11px] text-white/35">
              {searchResults.length === 0 ? "No files match this path filter." : `${searchResults.length} matching file${searchResults.length === 1 ? "" : "s"} across all folders`}
            </p>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto">
            {shown.length === 0 ? (
              <div className="flex h-full min-h-[220px] flex-col items-center justify-center gap-2 p-8 text-center">
                <Icon name="folder" className="h-7 w-7 text-white/20" />
                <p className="text-sm text-white/40">{searchQuery ? "No files match your search." : "This folder has no files yet."}</p>
                {!searchQuery && (
                  <button type="button" className={btnSubtle} onClick={() => openCreate("new-file")}>
                    Create the first file
                  </button>
                )}
              </div>
            ) : (
              <ul className="m-0 list-none p-0">
                {shown.map((item) => {
                  const isDir = item.type === "dir";
                  const checked = selected.has(item.path);
                  const name = basenameOf(item.path);
                  return (
                    <li
                      key={`${item.type}:${item.path}`}
                      className={`flex items-center gap-2 border-b border-white/[0.04] px-3 py-1.5 last:border-0 ${checked ? "bg-red-500/[0.07]" : "hover:bg-white/[0.025]"}`}
                    >
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 flex-none accent-red-500"
                        checked={checked}
                        onChange={() => toggleSelection(item.path)}
                        aria-label={`${checked ? "Unselect" : "Select"} ${item.path}`}
                      />
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-1 py-1 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400"
                        onClick={() => {
                          if (isDir) {
                            setDir(item.path);
                            setQuery("");
                            setFlash(null);
                          } else {
                            void openFile(item.path);
                          }
                        }}
                        title={isDir ? `Open folder ${item.path}` : `Open ${item.path}`}
                      >
                        <Icon
                          name={isDir ? "folder" : isImagePath(item.path) ? "image" : "file"}
                          className={`h-4 w-4 flex-none ${isDir ? "text-amber-300/75" : "text-white/30"}`}
                        />
                        <span className={`truncate ${isDir ? "font-medium text-white/85" : "font-mono text-[12px] text-white/65"}`}>
                          {searchQuery ? item.path : name}
                        </span>
                      </button>
                      {isDir ? (
                        <span className="flex-none text-[10px] uppercase tracking-[0.16em] text-white/20">folder</span>
                      ) : (
                        <span className="flex-none font-mono text-[10px] text-white/25">{formatBytes(item.size)}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="border-t border-white/[0.07] px-4 py-2.5 text-[11px] leading-relaxed text-white/30">
            Empty folders cannot exist in Git. A new folder therefore contains a <code className="text-white/45">.gitkeep</code> file.
          </div>
        </section>

        {/* ---------------------------------------------------------- editor / preview */}
        <section className={`${cardClass} flex h-[72vh] min-h-[520px] flex-col overflow-hidden xl:h-auto xl:min-h-0`} aria-label="File editor">
          {loadingFile ? (
            <div className="flex flex-1 items-center justify-center gap-2 text-sm text-white/40" role="status">
              <Icon name="refresh" className="h-4 w-4 animate-spin" /> Loading file from GitHub…
            </div>
          ) : !editor ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <div className="grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.03]">
                <Icon name="code" className="h-6 w-6 text-white/40" />
              </div>
              <p className="text-sm font-semibold text-white/80">Select a file to view or edit its code</p>
              <p className="max-w-sm text-xs leading-relaxed text-white/35">
                Pick any file in the repository. Saving creates one commit on <span className="font-medium text-white/55">{snapshot.branch}</span> through GitHub&apos;s API and requires the loaded head to still match, so concurrent work is never overwritten silently.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs text-white/75">{editor.path}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-white/35">
                    <span>{formatBytes(editor.size)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{editor.binary ? (editor.image ? "image" : "binary") : "UTF-8 text"}</span>
                    {editor.binary && <><span aria-hidden="true">·</span><span>read-only preview</span></>}
                    {dirty && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/20 bg-amber-300/10 px-2 py-0.5 font-semibold text-amber-200">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-hidden="true" />
                        Unsaved changes
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!editor.binary && (
                    <button type="button" className={`${btnGhost} px-3 py-2 text-xs`} onClick={closeEditor} disabled={busy}>
                      Close
                    </button>
                  )}
                  {!editor.binary && (
                    <button
                      type="button"
                      className={`${btnPrimary} px-3.5 py-2 text-xs`}
                      onClick={() => void saveEditor()}
                      disabled={busy || !dirty}
                      title="Save and create one commit on GitHub"
                    >
                      <Icon name={busy ? "refresh" : "save"} className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
                      {busy ? "Pushing…" : "Save & push"}
                    </button>
                  )}
                </div>
              </div>

              {editor.binary ? (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5">
                  {editor.image && editor.base64 && !editor.tooLarge ? (
                    <div className="grid flex-1 place-items-center rounded-xl border border-white/10 bg-black/30 p-4">
                      <img
                        src={`data:${editor.mime};base64,${editor.base64}`}
                        alt={`Preview of ${basenameOf(editor.path)} in the repository`}
                        className="max-h-[430px] w-auto max-w-full rounded-lg object-contain"
                      />
                    </div>
                  ) : (
                    <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/10 bg-black/20 p-8 text-center">
                      <Icon name={editor.image ? "image" : "file"} className="h-7 w-7 text-white/25" />
                      <p className="text-sm text-white/60">
                        {editor.tooLarge
                          ? `This file is ${formatBytes(editor.size)}, above the 4 MB browser preview limit.`
                          : editor.image
                            ? "The image could not be previewed here."
                            : "This is a binary file, so it does not have a text preview."}
                      </p>
                      <p className="max-w-md text-xs leading-relaxed text-white/35">
                        Binary files can still be selected and copied, moved, renamed or deleted from the file list. Open them on GitHub to inspect or replace them.
                      </p>
                    </div>
                  )}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {editor.base64 && !editor.tooLarge && (
                      <a href={`data:${editor.mime};base64,${editor.base64}`} download={basenameOf(editor.path)} className={`${btnGhost} px-3 py-2 text-xs`}>
                        <Icon name="download" className="h-3.5 w-3.5" /> Download
                      </a>
                    )}
                    <GitHubLink href={githubBlobUrl(editor.path)}>Open on GitHub</GitHubLink>
                    <button type="button" className={`${btnGhost} ml-auto px-3 py-2 text-xs`} onClick={() => setEditor(null)}>
                      Close
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-white/[0.05] px-4 py-2.5">
                    <label htmlFor="ga-fm-commit-message" className="text-[11px] text-white/35">
                      Commit message
                    </label>
                    <input
                      id="ga-fm-commit-message"
                      type="text"
                      value={editor.commitMessage}
                      onChange={(event) => setEditor((prev) => (prev ? { ...prev, commitMessage: event.target.value } : prev))}
                      maxLength={2000}
                      disabled={busy}
                      className="min-w-[180px] flex-1 rounded-lg border border-white/10 bg-black/30 px-3 py-1.5 font-mono text-[11.5px] text-white/70 outline-none transition focus:border-red-400/60"
                      placeholder={`Update ${editor.path}`}
                    />
                    <span className="hidden text-[11px] text-white/25 sm:inline">Ctrl/⌘ + S</span>
                  </div>

                  <textarea
                    ref={editorRef}
                    value={editor.text}
                    onChange={(event) => setEditor((prev) => (prev ? { ...prev, text: event.target.value } : prev))}
                    onKeyDown={onEditorKeyDown}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    wrap="off"
                    readOnly={busy}
                    aria-label={`Code editor for ${editor.path}`}
                    className="min-h-0 flex-1 resize-none overflow-auto whitespace-pre rounded-none border-0 bg-[#070a10] px-4 py-4 font-mono text-[12.5px] leading-6 text-white/85 outline-none [tab-size:2] placeholder:text-white/20"
                    placeholder="Start typing the file content…"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] px-4 py-2.5 text-[11px] text-white/30">
                    <span>
                      {editor.path.startsWith("src/data/") && editor.path.endsWith(".json")
                        ? "JSON syntax is checked before pushing."
                        : "UTF-8 text · one commit per save"}
                    </span>
                    <GitHubLink href={githubBlobUrl(editor.path)}>Open current file on GitHub</GitHubLink>
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </div>

      {/* ---------------------------------------------------------- modal */}
      {modal && (
        <div
          className={modalBackdrop}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <div className={modalClass} role="dialog" aria-modal="true" aria-labelledby="ga-fm-modal-title">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-red-300/80">Push to GitHub</p>
                <h3 id="ga-fm-modal-title" className="mt-1 font-display text-3xl leading-none tracking-[0.03em] text-white">
                  {modalTitle}
                </h3>
              </div>
              <button type="button" className={iconButton} onClick={closeModal} disabled={modalBusy} aria-label="Close dialog">
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              {modal.kind !== "delete" ? (
                <div>
                  <label htmlFor="ga-fm-modal-input" className={labelClass}>
                    {modalFieldLabel}
                  </label>
                  <input
                    id="ga-fm-modal-input"
                    type="text"
                    autoFocus
                    value={modal.value}
                    onChange={(event) => setModal({ ...modal, value: event.target.value })}
                    onFocus={(event) => {
                      if (modal.kind === "new-file" || modal.kind === "new-folder") event.currentTarget.select();
                    }}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    disabled={modalBusy}
                    className={`${inputClass} mt-1.5 font-mono text-[12.5px]`}
                    placeholder={modal.kind === "new-file" ? "folder/new-file.txt" : modal.kind === "new-folder" ? "folder/new-folder" : "full/path/in/repository"}
                  />
                </div>
              ) : (
                <div>
                  <p className="text-sm font-medium text-white/80">
                    {modal.targets.length === 1 ? modal.targets[0] : `${modal.targets.length} selected items`}
                  </p>
                  {modalCount > 0 && (
                    <ul className="mt-2 max-h-36 list-none space-y-1 overflow-y-auto rounded-xl border border-white/[0.07] bg-black/20 p-2 font-mono text-[11px] text-white/45">
                      {modal.targets.slice(0, 12).map((target) => (
                        <li key={target} className="truncate">
                          {target}
                        </li>
                      ))}
                      {modal.targets.length > 12 && <li>… and {modal.targets.length - 12} more</li>}
                    </ul>
                  )}
                </div>
              )}

              {modalHint && <p className="text-xs leading-relaxed text-white/40">{modalHint}</p>}

              {modal.kind === "delete" && (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-red-400/15 bg-red-500/[0.05] p-3 text-xs leading-relaxed text-red-100/80">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 flex-none accent-red-500"
                    checked={modal.confirmed}
                    onChange={(event) => setModal({ ...modal, confirmed: event.target.checked })}
                    disabled={modalBusy}
                  />
                  <span>
                    I understand that this creates a commit on <span className="font-semibold text-red-100">{connection.branch}</span> which removes the selected file{modalCount === 1 ? "" : "s"} from the current tree.
                  </span>
                </label>
              )}

              {modalError && (
                <div role="alert" className="rounded-xl border border-red-400/25 bg-red-500/[0.08] px-4 py-3 text-xs leading-relaxed text-red-100">
                  {modalError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/[0.07] pt-4">
                <button type="button" className={`${btnGhost} px-3.5 py-2 text-xs`} onClick={closeModal} disabled={modalBusy}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={`${modal.kind === "delete" ? "inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400 disabled:cursor-not-allowed disabled:opacity-45" : btnPrimary} px-4 py-2.5 text-sm`}
                  onClick={() => void submitModal()}
                  disabled={modalBusy || (modal.kind === "delete" && !modal.confirmed)}
                >
                  <Icon name={modalBusy ? "refresh" : modal.kind === "delete" ? "trash" : modal.kind === "copy" ? "copy" : "upload"} className={`h-4 w-4 ${modalBusy ? "animate-spin" : ""}`} />
                  {modalBusy ? "Pushing…" : modal.kind === "copy" ? "Copy & push" : modal.kind === "move" ? "Move & push" : modal.kind === "rename" ? "Rename & push" : modal.kind === "delete" ? "Delete & push" : "Create & push"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
