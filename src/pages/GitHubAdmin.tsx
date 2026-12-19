import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import ApiPublisher from "../components/githubadmin/ApiPublisher";
import PortfolioUpdate from "../components/githubadmin/PortfolioUpdate";
import FileManager from "../components/githubadmin/FileManager";
import ProjectComposer from "../components/githubadmin/ProjectComposer";
import Icon from "../components/Icon";
import { info } from "../lib/data";
import { onLink } from "../lib/router";
import { useSeo } from "../lib/seo";
import {
  ADMIN_PAGE_DESCRIPTION,
  ADMIN_PAGE_TITLE,
  CONNECTION_COOKIE,
  DEFAULT_OWNER,
  DEFAULT_REPO,
  adminErrorText,
  clearStoredConnection,
  connectionSummary,
  cookieSupport,
  loadSnapshot,
  loadStoredConnection,
  openConnectionToken,
  saveStoredConnection,
  sealConnectionToken,
  verifyGitHubAccess,
  type AccessCheck,
  type ConnectionSummary,
  type GitHubSnapshot,
  type StoredConnection,
} from "../lib/githubAdmin";
import {
  btnDanger,
  btnGhost,
  btnPrimary,
  cardClass,
  chipClass,
  formatWhen,
  inputClass,
  labelClass,
  shortSha,
} from "../components/githubadmin/ui";

type Phase = "checking" | "setup" | "login" | "ready";
type Tab = "api" | "update" | "overview" | "files" | "project" | "connection";
type Unlocked = { stored: StoredConnection; token: string; access: AccessCheck; snapshot: GitHubSnapshot };

const TABS: { id: Tab; label: string; icon: string; blurb: string }[] = [
  { id: "overview", label: "Overview", icon: "grid", blurb: "Connection, repository health and publishing flow" },
  { id: "files", label: "Repository files", icon: "folder", blurb: "Browse, edit and push files and folders" },
  { id: "update", label: "GitHub uploader", icon: "upload", blurb: "Review a ZIP or copy files between branches and repositories" },
  { id: "api", label: "Add API", icon: "code", blurb: "Publish a Node.js endpoint to the connected repository" },
  { id: "project", label: "Add project", icon: "plus", blurb: "Create a project page and discovery entries" },
  { id: "connection", label: "Connection", icon: "key", blurb: "Saved GitHub connection and security" },
];

const ART_BACKGROUND =
  "radial-gradient(circle at 12% -8%, rgba(225,29,46,0.16), transparent 42%), radial-gradient(circle at 100% 0%, rgba(56,189,248,0.06), transparent 32%), #06080d";

/* ------------------------------------------------------------------ shared gates */

function GateLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-[#06080d] px-4 py-8 text-white/90 antialiased sm:px-6">
      <div className="pointer-events-none absolute -left-48 top-[-14rem] h-[36rem] w-[36rem] rounded-full bg-red-600/15 blur-[130px]" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-48 bottom-[-16rem] h-[36rem] w-[36rem] rounded-full bg-sky-500/10 blur-[130px]" aria-hidden="true" />
      <div className="relative grid w-full max-w-5xl overflow-hidden rounded-3xl border border-white/10 bg-[#0a0e15]/95 shadow-[0_50px_120px_-60px_rgba(0,0,0,1)] lg:grid-cols-[1.02fr_0.98fr]">
        <aside
          className="relative hidden flex-col justify-between gap-10 overflow-hidden p-9 lg:flex"
          style={{ background: "linear-gradient(155deg, rgba(225,29,46,0.20), transparent 44%), #090c12" }}
        >
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-red-600 font-display text-2xl leading-none text-white">P</span>
            <div>
              <p className="font-display text-2xl leading-none tracking-[0.08em] text-white">PROBOY</p>
              <p className="mt-1 text-[10px] uppercase tracking-[0.3em] text-white/35">Owner console</p>
            </div>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-red-300/80">GitHub direct mode</p>
            <p className="mt-5 font-display text-6xl leading-[0.9] tracking-[0.02em] text-white">
              YOUR REPO.
              <br />
              YOUR COMMITS.
              <br />
              <span className="text-red-400">NO ENV VARS.</span>
            </p>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-white/50">
              Bring a GitHub token and a local admin password. This console talks straight to the GitHub API from this browser — no server
              variables, no database and no build-time secret.
            </p>
          </div>

          <ul className="list-none space-y-3.5 p-0 text-sm text-white/55">
            {[
              ["folder", "Browse, edit, copy, move, rename and bulk-delete repository files."],
              ["upload", "Every save is a real commit on your selected branch."],
              ["plus", "New projects automatically reach the sitemap, schema and AI/GEO files."],
              ["lock", "The token is AES-256-GCM encrypted inside a first-party cookie."],
            ].map(([icon, text]) => (
              <li key={text} className="flex gap-3">
                <span className="mt-0.5 grid h-7 w-7 flex-none place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-white/50">
                  <Icon name={icon} className="h-3.5 w-3.5" />
                </span>
                <span className="leading-relaxed">{text}</span>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between gap-4 border-t border-white/[0.07] pt-5 text-[11px] text-white/30">
            <a href="/" onClick={onLink} className="transition hover:text-white/70">← Back to public site</a>
            <span>{info.brand} · {info.siteUrl.replace(/^https?:\/\//, "")}</span>
          </div>
        </aside>

        <section className="min-w-0 p-6 sm:p-8 lg:p-10">{children}</section>
      </div>
    </div>
  );
}

function CheckingScreen() {
  return (
    <GateLayout>
      <div className="flex min-h-[360px] flex-col justify-center">
        <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-red-300/75">GitHub direct mode</p>
        <h1 className="mt-3 font-display text-4xl leading-[0.95] tracking-[0.03em] text-white sm:text-5xl">Opening the owner console…</h1>
        <p className="mt-5 flex items-center gap-2 text-sm text-white/45" role="status">
          <Icon name="refresh" className="h-4 w-4 animate-spin" />
          Reading this browser&apos;s saved GitHub connection.
        </p>
        <p className="mt-3 text-xs leading-relaxed text-white/30">
          The connection cookie only contains an encrypted token. Your plaintext GitHub token stays in page memory after you unlock it with your password.
        </p>
      </div>
    </GateLayout>
  );
}

function ErrorBox({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-400/25 bg-red-500/[0.08] px-4 py-3 text-sm text-red-100">
      <Icon name="close" className="mt-0.5 h-4 w-4 flex-none" />
      <p className="min-w-0 break-words leading-relaxed">{message}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ setup */

function SetupPanel({ onConnected }: { onConnected: (data: Unlocked) => void }) {
  const [owner, setOwner] = useState(DEFAULT_OWNER);
  const [repo, setRepo] = useState(DEFAULT_REPO);
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    const cleanOwner = owner.trim();
    const cleanRepo = repo.trim();
    const cleanToken = token.trim();
    const cleanUsername = username.trim();
    if (!cleanOwner || !cleanRepo) return setError("Enter your GitHub username (or organisation) and repository name.");
    if (!cleanToken) return setError("Enter a GitHub token. A fine-grained token scoped to this repository is recommended.");
    if (!/^[A-Za-z0-9._-]{3,32}$/.test(cleanUsername)) {
      return setError("Login username: 3–32 characters using letters, numbers, dots, dashes or underscores.");
    }
    if (password.length < 8) return setError("Choose an admin password with at least 8 characters.");
    if (password !== confirm) return setError("The two passwords do not match.");

    setBusy(true);
    try {
      if (!cookieSupport()) {
        throw new Error(
          "Cookies are blocked in this browser context. Allow first-party cookies for this site and open /admin directly over HTTPS (or on localhost).",
        );
      }
      const verified = await verifyGitHubAccess(cleanToken, cleanOwner, cleanRepo);
      if (!verified.canPush) {
        throw new Error(
          "This token can read the repository but cannot push. Grant the fine-grained token Contents: Read and write and Metadata: Read (plus Workflows: Read and write if you edit workflow files).",
        );
      }
      const sealed = await sealConnectionToken(cleanToken, password);
      const ownerLogin = verified.repo.owner?.login || verified.repo.full_name.split("/")[0] || cleanOwner;
      const connection: StoredConnection = {
        v: 1,
        owner: ownerLogin,
        repo: verified.repo.name || cleanRepo,
        branch: verified.repo.default_branch || "main",
        login: cleanUsername,
        createdAt: Date.now(),
        ...sealed,
      };
      const snapshot = await loadSnapshot(cleanToken, connection);
      saveStoredConnection(connection);
      onConnected({ stored: connection, token: cleanToken, access: verified, snapshot });
    } catch (err) {
      setError(adminErrorText(err));
      setBusy(false);
    }
  };

  return (
    <GateLayout>
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-red-300/75">First-time setup</p>
        <h1 className="mt-3 font-display text-4xl leading-[0.95] tracking-[0.03em] text-white sm:text-5xl">Connect GitHub.</h1>
        <p className="mt-4 max-w-lg text-sm leading-relaxed text-white/50">
          Add the repository details and your GitHub token once. Then choose the username and password you will use to unlock this console
          on this browser. Nothing here needs an environment variable.
        </p>

        <form className="mt-6 space-y-4" onSubmit={submit} noValidate autoComplete="off">
          <fieldset disabled={busy} className="min-w-0 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="ga-setup-owner" className={labelClass}>GitHub username / owner</label>
                <input
                  id="ga-setup-owner"
                  className={`${inputClass} mt-1.5 font-mono text-[12.5px]`}
                  value={owner}
                  onChange={(event) => setOwner(event.target.value)}
                  placeholder="proboy315"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={100}
                />
              </div>
              <div>
                <label htmlFor="ga-setup-repo" className={labelClass}>Repository name</label>
                <input
                  id="ga-setup-repo"
                  className={`${inputClass} mt-1.5 font-mono text-[12.5px]`}
                  value={repo}
                  onChange={(event) => setRepo(event.target.value)}
                  placeholder="prroboy"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={100}
                />
              </div>
            </div>

            <div>
              <label htmlFor="ga-setup-token" className={labelClass}>GitHub auth token</label>
              <div className="relative mt-1.5">
                <input
                  id="ga-setup-token"
                  className={`${inputClass} pr-20 font-mono text-[12px]`}
                  type={showToken ? "text" : "password"}
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  placeholder="github_pat_… or ghp_…"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={400}
                />
                <button
                  type="button"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-white/50 transition hover:border-white/25 hover:text-white"
                  onClick={() => setShowToken((value) => !value)}
                  aria-label={showToken ? "Hide token" : "Show token"}
                >
                  {showToken ? "Hide" : "Show"}
                </button>
              </div>
              <details className="mt-2 rounded-xl border border-white/[0.07] bg-black/20 px-3 py-2.5 text-xs leading-relaxed text-white/45">
                <summary className="cursor-pointer select-none font-medium text-white/65">Which token permissions do I need?</summary>
                <div className="mt-2 space-y-2">
                  <p>
                    Use a <strong className="font-semibold text-white/75">fine-grained personal access token</strong> with Repository access to{" "}
                    <span className="font-mono text-white/70">{owner || "owner"}/{repo || "repo"}</span> and these permissions:
                  </p>
                  <ul className="list-disc space-y-1 pl-4">
                    <li><strong className="font-semibold text-white/75">Contents: Read and write</strong> — read files, pushes and commits.</li>
                    <li><strong className="font-semibold text-white/75">Metadata: Read</strong> — required by GitHub for repository access.</li>
                    <li><strong className="font-semibold text-white/75">Workflows: Read and write</strong> — only if you edit files in <span className="font-mono">.github/workflows</span>.</li>
                  </ul>
                  <p>Classic tokens need the <span className="font-mono">repo</span> scope (and <span className="font-mono">workflow</span> for workflow files). GitHub shows the token once; this site never sees your GitHub password.</p>
                </div>
              </details>
            </div>

            <div className="grid gap-4 border-t border-white/[0.07] pt-4 sm:grid-cols-2">
              <div>
                <label htmlFor="ga-setup-login" className={labelClass}>Admin login username</label>
                <input
                  id="ga-setup-login"
                  className={`${inputClass} mt-1.5`}
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="choose a username"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={32}
                />
              </div>
              <div>
                <label htmlFor="ga-setup-password" className={labelClass}>Admin password</label>
                <input
                  id="ga-setup-password"
                  className={`${inputClass} mt-1.5`}
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="8+ characters"
                  autoComplete="new-password"
                  maxLength={200}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="ga-setup-confirm" className={labelClass}>Confirm admin password</label>
                <input
                  id="ga-setup-confirm"
                  className={`${inputClass} mt-1.5 sm:max-w-[calc(50%-0.5rem)]`}
                  type="password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  placeholder="repeat your password"
                  autoComplete="new-password"
                  maxLength={200}
                />
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-white/35">
              The password you choose is used locally to derive an AES-256-GCM key (PBKDF2-SHA-256, {(310_000).toLocaleString()} iterations). Only the encrypted token is stored,
              in the first-party cookie <span className="font-mono text-white/55">{CONNECTION_COOKIE}</span> for up to 30 days. The password itself is never stored or sent anywhere.
              Your plaintext token is only held in this tab&apos;s memory while you are unlocked and is sent only to <span className="font-mono">api.github.com</span>.
            </p>

            <ErrorBox message={error} />

            <button type="submit" className={`${btnPrimary} w-full`} disabled={busy}>
              <Icon name={busy ? "refresh" : "lock"} className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
              {busy ? "Verifying access and encrypting…" : "Verify, encrypt & connect"}
            </button>
          </fieldset>
        </form>

        <p className="mt-4 text-[11px] leading-relaxed text-white/30">
          Cookie storage is required for this zero-env design. If you open /admin in a context that blocks cookies, the console cannot save the
          encrypted connection. Already connected on another browser? Repeat this setup there with the same token or a new one.
        </p>
      </div>
    </GateLayout>
  );
}

/* ------------------------------------------------------------------ login */

function LoginPanel({
  connection,
  onUnlocked,
  onForget,
}: {
  connection: StoredConnection;
  onUnlocked: (data: Unlocked) => void;
  onForget: () => void;
}) {
  const summary: ConnectionSummary = connectionSummary(connection);
  const [username, setUsername] = useState(connection.login);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [failures, setFailures] = useState(0);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || cooldown > 0) return;
    setError("");
    if (username.trim().toLowerCase() !== connection.login.toLowerCase()) {
      setError("Incorrect username or password.");
      return;
    }
    if (!password) {
      setError("Enter your admin password.");
      return;
    }
    setBusy(true);
    try {
      const plainToken = await openConnectionToken(connection, password);
      const access = await verifyGitHubAccess(plainToken, connection.owner, connection.repo);
      const snapshot = await loadSnapshot(plainToken, connection);
      onUnlocked({ stored: connection, token: plainToken, access, snapshot });
    } catch (err) {
      const nextFailures = failures + 1;
      setFailures(nextFailures);
      if (nextFailures >= 5) {
        setFailures(0);
        setCooldown(60);
        setError("Too many failed unlocks. Wait 60 seconds before trying again.");
      } else {
        setError(adminErrorText(err));
      }
      setBusy(false);
    }
  };

  return (
    <GateLayout>
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-red-300/75">Connection saved</p>
        <h1 className="mt-3 font-display text-4xl leading-[0.95] tracking-[0.03em] text-white sm:text-5xl">Welcome back.</h1>
        <p className="mt-4 text-sm leading-relaxed text-white/50">
          Unlock the owner console for <span className="font-mono text-white/75">{summary.owner}/{summary.repo}</span> on{" "}
          <span className="font-mono text-white/75">{summary.branch}</span>. Your encrypted token is already in this browser&apos;s cookie.
        </p>

        <div className="mt-5 flex flex-wrap gap-2">
          <span className={chipClass}><Icon name="github" className="h-3.5 w-3.5" />{summary.owner}/{summary.repo}</span>
          <span className={chipClass}><Icon name="branch" className="h-3.5 w-3.5" />{summary.branch}</span>
          <span className={chipClass}><Icon name="user" className="h-3.5 w-3.5" />{summary.login}</span>
          <span className={chipClass}><Icon name="lock" className="h-3.5 w-3.5" />Saved {formatWhen(summary.createdAt)}</span>
        </div>

        <form className="mt-6 space-y-4" onSubmit={submit} noValidate autoComplete="off">
          <fieldset disabled={busy || cooldown > 0} className="min-w-0 space-y-4">
            <div>
              <label htmlFor="ga-login-username" className={labelClass}>Admin login username</label>
              <input
                id="ga-login-username"
                className={`${inputClass} mt-1.5`}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={32}
              />
            </div>
            <div>
              <label htmlFor="ga-login-password" className={labelClass}>Admin password</label>
              <div className="relative mt-1.5">
                <input
                  id="ga-login-password"
                  className={`${inputClass} pr-20`}
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  maxLength={200}
                  placeholder="your admin password"
                  autoFocus
                />
                <button
                  type="button"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-white/50 transition hover:border-white/25 hover:text-white"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <ErrorBox message={error} />

            <button type="submit" className={`${btnPrimary} w-full`} disabled={busy || cooldown > 0}>
              <Icon name={busy ? "refresh" : "unlock"} className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
              {cooldown > 0 ? `Try again in ${cooldown}s` : busy ? "Decrypting and checking GitHub access…" : "Unlock owner console"}
            </button>
          </fieldset>
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
          <p className="max-w-[26rem] text-[11px] leading-relaxed text-white/30">
            Login is required again after a page reload: only the encrypted token is saved, not your password. Forgot your password? The saved token
            cannot be recovered; forget this connection and add it again.
          </p>
          <button type="button" className={`${btnGhost} px-3 py-2 text-xs`} onClick={onForget}>
            <Icon name="trash" className="h-3.5 w-3.5" /> Forget connection
          </button>
        </div>
        <a href="/" onClick={onLink} className="mt-4 inline-flex text-[11px] text-white/35 transition hover:text-white/70">← Back to public site</a>
      </div>
    </GateLayout>
  );
}

/* ------------------------------------------------------------------ overview + connection */

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/[0.07] bg-black/20 px-3.5 py-3">
      <dt className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/30">{label}</dt>
      <dd className="mt-1.5 truncate font-mono text-sm text-white/80">{value}</dd>
    </div>
  );
}

function Overview({
  stored,
  access,
  snapshot,
  onOpenFiles,
  onOpenProject,
  onOpenConnection,
}: {
  stored: StoredConnection;
  access: AccessCheck;
  snapshot: GitHubSnapshot;
  onOpenFiles: () => void;
  onOpenProject: () => void;
  onOpenConnection: () => void;
}) {
  const dirs = new Set<string>();
  for (const entry of snapshot.entries) {
    const parts = entry.path.split("/");
    for (let i = 1; i < parts.length; i += 1) dirs.add(parts.slice(0, i).join("/"));
  }
  const owner = access.user.name || access.user.login;
  const commitsUrl = `https://github.com/${stored.owner}/${stored.repo}/commits/${snapshot.branch.split("/").map(encodeURIComponent).join("/")}`;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
      <section className={`${cardClass} min-w-0 p-5 sm:p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-red-300/75">Connected repository</p>
            <h2 className="mt-2 break-words font-display text-3xl leading-none tracking-[0.03em] text-white">{stored.owner}/{stored.repo}</h2>
            <p className="mt-2 text-sm text-white/40">Default branch <span className="font-mono text-white/65">{snapshot.branch}</span> is used unless you select another destination in GitHub uploader.</p>
          </div>
          <span className={`inline-flex flex-none items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] ${access.canPush ? "border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-200" : "border-amber-400/25 bg-amber-400/[0.08] text-amber-200"}`}>
            <Icon name={access.canPush ? "check" : "help"} className="h-3.5 w-3.5" />
            {access.canPush ? "Push access verified" : "Read-only token"}
          </span>
        </div>

        {!access.canPush && (
          <div role="alert" className="mt-4 rounded-xl border border-amber-400/25 bg-amber-400/[0.08] px-4 py-3 text-xs leading-relaxed text-amber-100">
            This token can read the repository but cannot push. Saving files will fail until the token has <strong className="font-semibold">Contents: Read and write</strong>{" "}
            (plus Metadata: Read). Forget this connection in the Connection tab and add a token with write access.
          </div>
        )}

        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Files" value={snapshot.entries.length.toLocaleString()} />
          <Stat label="Folders" value={dirs.size.toLocaleString()} />
          <Stat label="Head" value={shortSha(snapshot.headSha)} />
          <Stat label="Branch" value={snapshot.branch} />
        </dl>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button type="button" className={btnPrimary} onClick={onOpenFiles}>
            <Icon name="folder" className="h-4 w-4" /> Open repository files
          </button>
          <button type="button" className={btnGhost} onClick={onOpenProject}>
            <Icon name="plus" className="h-4 w-4" /> Add a project
          </button>
          <a href={`https://github.com/${stored.owner}/${stored.repo}`} target="_blank" rel="noopener noreferrer" className={`${btnGhost} px-3.5 py-2 text-xs`}>
            <Icon name="github" className="h-3.5 w-3.5" /> Repository on GitHub
          </a>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4 text-xs text-white/40">
          <p className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-8 w-8 flex-none place-items-center rounded-lg border border-white/10 bg-white/[0.03] font-mono text-[11px] text-white/60">
              {owner.slice(0, 2).toUpperCase()}
            </span>
            <span className="min-w-0">
              Commits are authored by <strong className="font-semibold text-white/70">@{access.user.login}</strong>
              <span className="block text-[11px] text-white/30">The GitHub account behind the token, not the local login name.</span>
            </span>
          </p>
          <a href={commitsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-red-300 transition hover:text-red-200">
            Commit history <Icon name="external" className="h-3.5 w-3.5" />
          </a>
        </div>
      </section>

      <section className={`${cardClass} min-w-0 p-5 sm:p-6`}>
        <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-red-300/75">Publishing flow</p>
        <h2 className="mt-2 font-display text-3xl leading-none tracking-[0.03em] text-white">From save to live.</h2>
        <ol className="mt-5 list-none space-y-4 p-0">
          {[
            ["01", "You save here", "A file edit, bulk action or new project becomes one Git commit via GitHub's API."],
            ["02", "GitHub receives the push", `The ref heads/${snapshot.branch} moves forward. If the branch changed while you were editing, the push is rejected instead of overwriting newer work.`],
            ["03", "Vercel builds the repo", "If this repository and branch are connected to a Vercel project, Vercel automatically builds and publishes dist/."],
            ["04", "Discovery files regenerate", "The build turns projects.json and friends.json into pages, sitemap.xml, JSON-LD, llms.txt, llms-full.txt and ai.txt."],
          ].map(([number, title, copy]) => (
            <li key={number} className="flex gap-3.5">
              <span className="mt-0.5 font-mono text-[11px] font-semibold text-red-300/70">{number}</span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-white/80">{title}</span>
                <span className="mt-1 block text-xs leading-relaxed text-white/40">{copy}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-5 rounded-xl border border-amber-400/15 bg-amber-400/[0.05] px-4 py-3 text-[11px] leading-relaxed text-amber-100/70">
          This console cannot see or operate your Vercel account. A push automatically deploys only when Vercel&apos;s Git integration is connected to this repository and branch; otherwise connect it once in Vercel. The build result and the public URL are checked on Vercel, not here.
        </p>
      </section>

      <section className={`${cardClass} min-w-0 p-5 sm:p-6 xl:col-span-2`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-red-300/75">Full repository control</p>
            <h2 className="mt-2 font-display text-3xl leading-none tracking-[0.03em] text-white">What you can do here</h2>
          </div>
          <button type="button" className={`${btnGhost} px-3.5 py-2 text-xs`} onClick={onOpenConnection}>
            <Icon name="key" className="h-3.5 w-3.5" /> Connection settings
          </button>
        </div>
        <ul className="mt-5 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
          {[
            ["folder", "Browse every tracked file and folder", "Navigate directories or search by path across the whole recursive tree."],
            ["edit", "Edit code and save to GitHub", "The editor validates JSON data files before saving; any file can be opened as UTF-8 or previewed as an image."],
            ["copy", "Copy, move, rename and delete", "Act on one item or select several for bulk copy and bulk delete in a single commit."],
            ["plus", "Add projects in one form", "The new project gets its own page, schema and sitemap entry after the next build."],
            ["history", "Safe, non-force pushes", "A stale base commit is rejected with a conflict. Nothing is force-pushed and nothing is rewritten."],
            ["lock", "Local-only credential handling", "Plaintext token in memory only; encrypted cookie at rest; no admin API and no environment variables."],
          ].map(([icon, title, copy]) => (
            <li key={title} className="flex gap-3 rounded-xl border border-white/[0.06] bg-black/20 p-4">
              <span className="mt-0.5 grid h-8 w-8 flex-none place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-white/50">
                <Icon name={icon} className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-white/80">{title}</span>
                <span className="mt-1 block text-xs leading-relaxed text-white/40">{copy}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[11px] leading-relaxed text-white/30">
          The local password only gates this browser UI and protects the encrypted token from casual access; it is not a server-side authorization
          boundary. Anyone who has the token can push to the repository, so keep the token fine-grained, store this password only with you, and avoid
          using this console on a shared or untrusted computer.
        </p>
      </section>
    </div>
  );
}

function ConnectionView({
  stored,
  access,
  onSignOut,
  onForget,
}: {
  stored: StoredConnection;
  access: AccessCheck;
  onSignOut: () => void;
  onForget: () => void;
}) {
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <section className={`${cardClass} min-w-0 p-5 sm:p-6`}>
        <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-red-300/75">Saved connection</p>
        <h2 className="mt-2 font-display text-3xl leading-none tracking-[0.03em] text-white">This browser&apos;s GitHub link</h2>
        <dl className="mt-5 grid gap-3 sm:grid-cols-2">
          <Stat label="Repository" value={`${stored.owner}/${stored.repo}`} />
          <Stat label="Branch" value={stored.branch} />
          <Stat label="Local login" value={stored.login} />
          <Stat label="GitHub account (token)" value={`@${access.user.login}`} />
          <Stat label="Connection saved" value={formatWhen(stored.createdAt)} />
          <Stat label="Push access" value={access.canPush ? "Yes" : "No (read-only)"} />
        </dl>
        <p className="mt-4 text-xs leading-relaxed text-white/35">
          Stored in cookie <span className="font-mono text-white/60">{CONNECTION_COOKIE}</span>, Path=/, SameSite=Strict, {typeof location !== "undefined" && location.protocol === "https:" ? "Secure, " : ""}for up to 30 days. Only the AES-GCM ciphertext of the token and public repository details are stored; your password is never stored.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" className={btnGhost} onClick={onSignOut}>
            <Icon name="logout" className="h-4 w-4" /> Sign out (keep connection)
          </button>
          <button type="button" className={btnDanger} onClick={onForget}>
            <Icon name="trash" className="h-4 w-4" /> Forget this device
          </button>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-white/30">
          Signing out removes the token from this page&apos;s memory until you enter your password again. Forgetting the device deletes the encrypted
          connection cookie; you will need the GitHub token again to reconnect.
        </p>
      </section>

      <section className={`${cardClass} min-w-0 p-5 sm:p-6`}>
        <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-red-300/75">Security notes</p>
        <h2 className="mt-2 font-display text-3xl leading-none tracking-[0.03em] text-white">Keep the keys safe.</h2>
        <ul className="mt-5 list-none space-y-3.5 p-0 text-sm leading-relaxed text-white/50">
          {[
            ["AES-256-GCM token encryption", `PBKDF2-SHA-256 with ${(310_000).toLocaleString()} iterations and a random 128-bit salt protects the token in the cookie. The plaintext token exists only in memory during an unlocked session.`],
            ["First-party cookie, not localStorage", "The connection cookie is readable by JavaScript on this origin, so a script injected into the site could access it. That is why the token is encrypted and scoped to one repository."],
            ["Fine-grained GitHub token", "Limit repository access to this repository, grant Contents: Read and write and Metadata: Read, add Workflows: Read and write only if needed, and set the shortest useful expiry."],
            ["No admin API path", "This console no longer depends on /api/admin/* or any environment variable. Repository reads and commits go directly to api.github.com from this tab."],
            ["Vercel auto-deploy", "Pushes are real commits, so Vercel deploys them when its Git integration is connected to this repository and branch. The deployment itself is managed by Vercel."],
          ].map(([title, copy]) => (
            <li key={title} className="flex gap-3">
              <Icon name="shield" className="mt-0.5 h-4 w-4 flex-none text-emerald-300/70" />
              <span>
                <strong className="font-semibold text-white/75">{title}.</strong> {copy}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ page */

export default function GitHubAdmin() {
  useSeo({
    title: ADMIN_PAGE_TITLE,
    description: ADMIN_PAGE_DESCRIPTION,
    path: "/admin",
    ogType: "website",
    noindex: true,
    jsonLd: [],
  });

  const [phase, setPhase] = useState<Phase>("checking");
  const [stored, setStored] = useState<StoredConnection | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [access, setAccess] = useState<AccessCheck | null>(null);
  const [snapshot, setSnapshot] = useState<GitHubSnapshot | null>(null);
  const [tab, setTab] = useState<Tab>("overview");

  useEffect(() => {
    const saved = loadStoredConnection();
    if (saved) {
      setStored(saved);
      setPhase("login");
    } else {
      setPhase("setup");
    }
  }, []);

  const refresh = useCallback(async (): Promise<GitHubSnapshot> => {
    if (!token || !stored) throw new Error("The admin session is locked. Unlock it again.");
    const next = await loadSnapshot(token, stored);
    setSnapshot(next);
    return next;
  }, [token, stored]);

  const acceptUnlocked = (data: Unlocked) => {
    setStored(data.stored);
    setToken(data.token);
    setAccess(data.access);
    setSnapshot(data.snapshot);
    setTab("overview");
    setPhase("ready");
  };

  const resetToSetup = () => {
    clearStoredConnection();
    setStored(null);
    setToken(null);
    setAccess(null);
    setSnapshot(null);
    setTab("overview");
    setPhase("setup");
  };

  const forgetConnection = () => {
    if (!window.confirm("Forget the saved GitHub connection in this browser? You will need to enter the GitHub token again to reconnect.")) return;
    resetToSetup();
  };

  const signOut = () => {
    setToken(null);
    setAccess(null);
    setSnapshot(null);
    setTab("overview");
    setPhase(stored ? "login" : "setup");
  };

  if (phase === "checking") return <CheckingScreen />;
  if (phase === "setup") return <SetupPanel onConnected={acceptUnlocked} />;
  if (phase === "login" && stored) return <LoginPanel connection={stored} onUnlocked={acceptUnlocked} onForget={forgetConnection} />;
  if (phase !== "ready" || !stored || !token || !access || !snapshot) return <CheckingScreen />;

  const userLabel = access.user.name || access.user.login;
  const initials = userLabel.slice(0, 2).toUpperCase();

  return (
    <div className="min-h-screen text-white/90 antialiased" style={{ background: ART_BACKGROUND }}>
      <div className="mx-auto grid min-h-screen w-full max-w-[1700px] lg:grid-cols-[268px_minmax(0,1fr)]">
        <aside className="flex min-w-0 flex-col gap-5 border-b border-white/10 bg-[#070a10]/80 p-4 sm:p-5 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-b-0 lg:border-r">
          <a href="/" onClick={onLink} className="flex items-center gap-3 self-start" aria-label="PROBOY home">
            <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-red-600 font-display text-2xl leading-none text-white">P</span>
            <span>
              <span className="block font-display text-2xl leading-none tracking-[0.08em] text-white">PROBOY</span>
              <span className="mt-1 block text-[10px] uppercase tracking-[0.28em] text-white/35">Owner console</span>
            </span>
          </a>

          <nav aria-label="Admin sections" className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
            {TABS.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => setTab(item.id)}
                  className={`inline-flex flex-none items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm transition lg:w-full ${
                    active
                      ? "bg-white/[0.08] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]"
                      : "text-white/50 hover:bg-white/[0.04] hover:text-white/90"
                  }`}
                  title={item.blurb}
                >
                  <Icon name={item.icon} className={`h-4 w-4 flex-none ${active ? "text-red-400" : "text-white/35"}`} />
                  <span className="whitespace-nowrap lg:whitespace-normal">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-auto hidden flex-col gap-3 lg:flex">
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Repository</p>
              <p className="mt-1 break-all font-mono text-xs text-white/70">{stored.owner}/{stored.repo}</p>
              <p className="mt-1.5 break-all text-[11px] text-white/35">
                <Icon name="branch" className="mr-1 inline h-3 w-3" />
                {snapshot.branch} · {shortSha(snapshot.headSha)}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 flex-none place-items-center rounded-xl border border-white/10 bg-white/[0.04] font-mono text-[11px] text-white/70">{initials}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-white/80">{userLabel}</span>
                <span className="block truncate text-[11px] text-white/35">@{access.user.login} · local login {stored.login}</span>
              </span>
            </div>
            <button type="button" className={`${btnGhost} w-full px-3 py-2 text-xs`} onClick={signOut}>
              <Icon name="logout" className="h-3.5 w-3.5" /> Sign out
            </button>
            <a href="/" onClick={onLink} className="px-1 text-[11px] text-white/35 transition hover:text-white/70">← Back to public site</a>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-4 lg:hidden">
            <span className="break-all font-mono text-[11px] text-white/45">{stored.owner}/{stored.repo} · {snapshot.branch}</span>
            <span className="flex items-center gap-2">
              <button type="button" className={`${btnGhost} px-3 py-2 text-xs`} onClick={signOut}>
                <Icon name="logout" className="h-3.5 w-3.5" /> Sign out
              </button>
              <a href="/" onClick={onLink} className="px-1 text-[11px] text-white/35 transition hover:text-white/70">Public site</a>
            </span>
          </div>
        </aside>

        <main className="min-w-0 px-4 pb-20 pt-6 sm:px-6 lg:px-8 lg:pt-8">
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-red-300/75">GitHub direct mode · no env variables · noindex</p>
              <h1 className="mt-2 font-display text-4xl leading-none tracking-[0.03em] text-white sm:text-5xl">Owner console</h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/40">
                You are working directly on <span className="font-mono text-white/65">{stored.owner}/{stored.repo}</span> at{" "}
                <span className="font-mono text-white/65">{snapshot.branch}</span> (HEAD {shortSha(snapshot.headSha)}).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`${chipClass} ${access.canPush ? "border-emerald-400/20 text-emerald-200" : "border-amber-400/25 text-amber-200"}`}>
                <Icon name={access.canPush ? "check" : "help"} className="h-3.5 w-3.5" />
                {access.canPush ? "Ready to push" : "Read-only token"}
              </span>
              <a href={`https://github.com/${stored.owner}/${stored.repo}`} target="_blank" rel="noopener noreferrer" className={`${btnGhost} px-3 py-2 text-xs`}>
                <Icon name="github" className="h-3.5 w-3.5" /> Open on GitHub
              </a>
            </div>
          </header>

          <div className="mt-7">
            {tab === "overview" && (
              <Overview
                stored={stored}
                access={access}
                snapshot={snapshot}
                onOpenFiles={() => setTab("files")}
                onOpenProject={() => setTab("project")}
                onOpenConnection={() => setTab("connection")}
              />
            )}
            {tab === "api" && <ApiPublisher token={token} connection={stored} snapshot={snapshot} refresh={refresh} />}
            {tab === "update" && <PortfolioUpdate token={token} connection={stored} refresh={refresh} />}
            {tab === "files" && <FileManager token={token} connection={stored} snapshot={snapshot} refresh={refresh} />}
            {tab === "project" && <ProjectComposer token={token} connection={stored} snapshot={snapshot} refresh={refresh} />}
            {tab === "connection" && <ConnectionView stored={stored} access={access} onSignOut={signOut} onForget={forgetConnection} />}
          </div>

          <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4 text-[11px] text-white/25">
            <span>{info.name} ({info.brand}) · GitHub direct owner console</span>
            <span className="inline-flex items-center gap-1.5">
              <Icon name="lock" className="h-3 w-3" /> noindex · excluded from sitemap · robots Disallow: /admin
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
}
