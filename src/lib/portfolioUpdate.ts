import {
  bytesToBase64,
  loadFileContent,
  loadSnapshot,
  normalizeRepoPath,
  type CommitOp,
  type GitHubTreeFile,
  type StoredConnection,
} from "./githubAdmin";

const MB = 1024 * 1024;
const limit = 25 * MB;
const ignored =
  /(^|\/)(?:\.git|\.work|\.workspace-scaffold-backup|\.vercel|\.ssh|\.aws|preserved-data|node_modules|dist|__MACOSX|\.DS_Store|\.env(?!\.example$)(?:\..*)?|\.npmrc|\.netrc|id_rsa|credentials\.json|sessions?\.json|connections\.json|otp\.json|sessions|.*\.(?:key|pem|p12|pfx|tsbuildinfo))(?:\/|$)/i;
export type Incoming = {
  path: string;
  size: number;
  executable: boolean;
  sha?: string;
  bytes?: Uint8Array;
  remote?: GitHubTreeFile;
};
export type Row = Incoming & {
  status: "New" | "Changed" | "Same" | "Excluded";
  previous?: GitHubTreeFile;
};

export function target(
  connection: StoredConnection,
  name: string,
  branch: string,
) {
  const [owner, repo, ...extra] = name.trim().split("/");
  if (
    extra.length ||
    !/^[\w-]+$/.test(owner) ||
    !repo ||
    !/^[\w.-]+$/.test(repo) ||
    /^\.+$/.test(repo)
  )
    throw Error("Use owner/repository.");
  if (
    !branch ||
    branch !== normalizeRepoPath(branch) ||
    /[~^:?*\[\s\\]|\.\.|@\{/.test(branch)
  )
    throw Error("Enter an existing branch name.");
  return { ...connection, owner, repo, branch };
}

export async function readZip(file: File, strip: boolean) {
  if (file.size > 64 * MB) throw Error("ZIP exceeds 64 MiB.");
  const { ZipReader, BlobReader } = await import("@zip.js/zip.js");
  const reader = new ZipReader(new BlobReader(file), {
    strictness: "strict",
    checkCrc32: true,
    useWebWorkers: false,
  });
  const items: Incoming[] = [];
  let count = 0,
    total = 0;
  try {
    for await (const entry of reader.getEntriesGenerator()) {
      if (++count > 5000) throw Error("Too many ZIP entries (maximum 5,000).");
      if (entry.directory || entry.filename.startsWith("__MACOSX/")) continue;
      const path = entry.filename;
      if (
        entry.encrypted ||
        entry.symlink ||
        path.includes("\\") ||
        path.includes(":")
      )
        throw Error(`Unsupported ZIP entry: ${path}`);
      const size = entry.uncompressedSize;
      const item: Incoming = { path, size, executable: entry.executable };
      items.push(item);
      if (ignored.test(path) || size > limit) continue;
      if ((total += size) > 100 * MB)
        throw Error("Expanded files exceed 100 MiB.");
      const bytes = new Uint8Array(size);
      let offset = 0;
      await entry.getData(
        new WritableStream<Uint8Array>({
          write(chunk) {
            bytes.set(chunk, offset);
            offset += chunk.length;
          },
        }),
      );
      if (offset !== size) throw Error(`Size mismatch: ${path}`);
      item.bytes = bytes;
    }
  } finally {
    await reader.close();
  }
  if (!items.length) throw Error("No files in this ZIP.");
  const folder = items[0].path.split("/")[0] + "/";
  const wrapper =
    strip &&
    items.every((i) => i.path.startsWith(folder)) &&
    !ignored.test(folder)
      ? folder
      : "";
  if (wrapper)
    for (const item of items) item.path = item.path.slice(wrapper.length);
  return { items, wrapper };
}

async function gitSha(bytes: Uint8Array) {
  const header = new TextEncoder().encode(`blob ${bytes.length}\0`);
  const data = new Uint8Array(bytes.length + header.length);
  data.set(header);
  data.set(bytes, header.length);
  const digest = await crypto.subtle.digest("SHA-1", data);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
async function matches(item: Incoming, sha: string) {
  if (item.sha) return item.sha === sha;
  const bytes = item.bytes!;
  if ((await gitSha(bytes)) === sha) return true;
  if (!bytes.includes(13) || bytes.includes(0)) return false;
  try {
    const text = new TextDecoder("utf-8", {
      fatal: true,
      ignoreBOM: true,
    }).decode(bytes);
    return (
      text.includes("\r\n") &&
      (await gitSha(new TextEncoder().encode(text.replace(/\r\n/g, "\n")))) ===
        sha
    );
  } catch {
    return false;
  }
}
export async function analyze(
  token: string,
  dest: StoredConnection,
  source: StoredConnection | undefined,
  file: File | undefined,
  strip: boolean,
  prefix: string,
) {
  if (!source && !file) throw Error("Choose a ZIP file.");
  if (
    source &&
    source.owner.toLowerCase() === dest.owner.toLowerCase() &&
    source.repo.toLowerCase() === dest.repo.toLowerCase() &&
    source.branch === dest.branch
  )
    throw Error("Choose a different source or branch.");
  const root = prefix ? normalizeRepoPath(prefix) + "/" : "";
  const snapshot = await loadSnapshot(token, dest, true);
  const { items, wrapper } = source
    ? {
        items: (await loadSnapshot(token, source, true)).entries.map(
          (remote): Incoming => ({
            ...remote,
            remote,
            executable: remote.mode === "100755",
          }),
        ),
        wrapper: "",
      }
    : await readZip(file!, strip);
  const existing = new Map(snapshot.entries.map((f) => [f.path, f]));
  const seen = new Set<string>();
  const rows: Row[] = [];
  for (const item of items) {
    const path = root + item.path;
    if (seen.has(path)) throw Error(`Duplicate path: ${path}`);
    seen.add(path);
    const previous = existing.get(path);
    const excluded =
      ignored.test(path) || item.size > limit || (!item.bytes && !item.remote);
    if (!excluded && normalizeRepoPath(path) !== path)
      throw Error(`Invalid path: ${path}`);
    const status = excluded
      ? "Excluded"
      : !previous
        ? "New"
        : (await matches(item, previous.sha))
          ? "Same"
          : "Changed";
    rows.push({ ...item, path, status, previous });
  }
  const extra = [...existing.keys()].filter((path) => !seen.has(path));
  return { snapshot, rows, wrapper, extra, dest, source };
}
export type Review = Awaited<ReturnType<typeof analyze>>;
export async function operation(
  token: string,
  source: StoredConnection | undefined,
  row: Row,
): Promise<CommitOp> {
  if (row.status !== "New" && row.status !== "Changed")
    throw Error("File is not eligible for upload.");
  if (!row.size) return { op: "write", path: row.path, content: "" };
  const base64 = row.bytes
    ? bytesToBase64(row.bytes)
    : (await loadFileContent(token, source!, row.remote!, limit)).base64;
  if (!base64) throw Error(`Cannot read ${row.path}`);
  return { op: "upload", path: row.path, base64, executable: row.executable };
}
export async function compare(token: string, review: Review, row: Row) {
  if (Math.max(row.size, row.previous?.size || 0) > 512000)
    throw Error("Text preview is limited to 500 KiB per side.");
  const before = row.previous
    ? (await loadFileContent(token, review.dest, row.previous)).text
    : "";
  const after = row.bytes
    ? row.bytes.includes(0)
      ? null
      : new TextDecoder().decode(row.bytes)
    : (await loadFileContent(token, review.source!, row.remote!)).text;
  if (before === null || after === null)
    throw Error("Binary file — no text preview.");
  return {
    path: row.path,
    lines: [before, after].map((t) => t.split(/\r?\n/)),
  };
}
