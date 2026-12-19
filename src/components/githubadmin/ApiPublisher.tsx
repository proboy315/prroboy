import { useState, type FormEvent } from 'react';
import { commitChanges, type GitHubSnapshot, type StoredConnection } from '../../lib/githubAdmin';
import { prepareEndpoint } from '../../lib/apiPublisher';
import { btnGhost, btnPrimary, cardClass, inputClass, labelClass, textareaClass } from './ui';

const sample = `export function GET(request) {
  const name = new URL(request.url).searchParams.get('name') || 'world';
  return Response.json({ message: 'Hello, ' + name });
}`;

type Plan = Awaited<ReturnType<typeof prepareEndpoint>>;

export default function ApiPublisher({token, connection, snapshot, refresh}: {
  token: string; connection: StoredConnection; snapshot: GitHubSnapshot; refresh: () => Promise<unknown>;
}) {
  const [route, setRoute] = useState('');
  const [code, setCode] = useState('');
  const [modules, setModules] = useState('');
  const [lock, setLock] = useState<File>();
  const [plan, setPlan] = useState<Plan>();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<{url: string; endpoint: string}>();
  const destination = `${connection.owner}/${connection.repo} · ${connection.branch}`;
  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    setError('');
    try { await action(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Request failed. Check your connection.'); }
    finally { setBusy(''); }
  }
  function review(event: FormEvent) {
    event.preventDefault();
    void run('Checking files and packages…', async () => {
      setPlan(await prepareEndpoint(token, connection, snapshot, route, code, modules, lock));
    });
  }
  function publish() {
    if (!plan || !window.confirm(`Push ${plan.path} to ${destination}? This may deploy public server code with access to your host environment.`)) return;
    void run('Pushing to GitHub…', async () => {
      const result = await commitChanges(token, connection, snapshot, `Add Node endpoint ${plan.path}`, plan.ops);
      setResult({url: result.htmlUrl, endpoint: '/' + plan.path.slice(0, -4)});
      setPlan(undefined);
      setCode(''); setModules(''); setRoute(''); setLock(undefined);
      try { await refresh(); } catch { setError('Push succeeded. Reload to refresh the file list.'); }
    });
  }
  return <section className={`${cardClass} space-y-5 p-4 text-sm text-white/75 md:p-7`}>
    <div><h2 className="text-xl font-bold text-white">Add API</h2>
      <p className="mt-2 break-all">Node.js · {destination}</p>
      <p className="mt-2">Connect this branch to Vercel for automatic deployment on push. Static previews do not run Node functions.</p>
    </div>
    {result ? <div className="space-y-4" role="status">
      <p className="text-emerald-300 break-all">Pushed {result.endpoint} to GitHub. Check your hosting dashboard for deployment status.</p>
      <a className="underline" href={result.url} target="_blank" rel="noreferrer">View commit ↗</a>
      <div><button type="button" className={btnGhost} disabled={!!busy} onClick={() => setResult(undefined)}>Add another API</button></div>
    </div> : <form onSubmit={review}>
      <fieldset disabled={!!busy || !!plan} className="min-w-0 space-y-5">
        <label className="block space-y-2"><span className={labelClass}>Endpoint path</span>
          <div className="flex items-center gap-2"><span className="font-mono">/api/</span><input required className={inputClass} placeholder="tools/hello" value={route} onChange={e => setRoute(e.target.value)}/></div>
        </label>
        <div className="flex flex-wrap gap-3 items-center">
          <label className="space-y-2 min-w-0"><span className={labelClass}>Upload JavaScript · up to 1 MiB</span>
            <input className="block max-w-full file:mr-3 file:rounded-lg file:bg-white file:text-black file:px-4 file:py-2" type="file" accept=".js,.mjs" onChange={event => {
              const file = event.target.files?.[0]; event.target.value = '';
              if (!file || (code && !window.confirm('Replace the editor contents?'))) return;
              void run('Reading source…', async () => {
                if (file.size > 1048576 || !/\.m?js$/i.test(file.name)) throw Error('Choose a .js or .mjs file up to 1 MiB.');
                setCode(new TextDecoder('utf-8', {fatal:true}).decode(await file.arrayBuffer()));
                if (!route) setRoute(file.name.replace(/\.m?js$/i,''));
              });
            }}/>
          </label>
          <button type="button" className={btnGhost} onClick={() => {if (!code || window.confirm('Replace the editor contents?')) setCode(sample);}}>Use example</button>
        </div>
        <label className="block space-y-2"><span className={labelClass}>Paste or edit Node.js code</span>
          <textarea required spellCheck={false} className={`${textareaClass} font-mono`} rows={12} value={code} placeholder={sample} onChange={event => setCode(event.target.value)}/>
        </label>
        <p>Use a Vercel handler, not a listening server. Only publish trusted code. Endpoints are public unless you implement authentication. Keep secrets in host environment variables.</p>
        <label className="block space-y-2"><span className={labelClass}>Public npm modules · optional</span>
          <input className={inputClass} value={modules} placeholder="zod, nanoid@5.0.9" onChange={event => {setModules(event.target.value); if (!event.target.value.trim()) setLock(undefined);}}/>
        </label>
        {modules.trim() && <label className="block space-y-2"><span className={labelClass}>Matching package-lock.json · for npm ci</span>
          <input className="block max-w-full" type="file" accept=".json" onChange={event => setLock(event.target.files?.[0])}/>
          <span className="block">{lock?.name || 'New modules will be pinned in package.json. Without a matching lockfile use npm install, not npm ci.'}</span>
        </label>}
        {!plan && <button className={btnPrimary}>Review changes →</button>}
      </fieldset>
      {plan && <div className="mt-5 rounded-xl border border-white/10 p-4 space-y-4 break-all" role="status">
        <strong className="text-white">New function · {plan.path}</strong>
        {plan.additions.length > 0 && <>
          <p>New dependencies in package.json: {plan.additions.join(', ')}</p>
          <p className="text-amber-300">{lock ? 'Also replacing package-lock.json. Only upload a trusted lockfile.' : 'Lockfiles will not change. Frozen installs can fail. Generate a matching package-lock.json with:'}</p>
          {!lock && <code className="block select-all">npm install --package-lock-only --ignore-scripts --save-exact {plan.additions.join(' ')}</code>}
        </>}
        <div className="flex flex-wrap gap-3"><button className={btnGhost} type="button" disabled={!!busy} onClick={() => setPlan(undefined)}>Back to edit</button>
        <button className={btnPrimary} type="button" disabled={!!busy} onClick={publish}>Push API to GitHub</button></div>
      </div>}
    </form>}
    {busy && <p role="status">{busy}</p>}
    {error && <p role="alert" className="text-rose-300 break-words">{error}</p>}
  </section>;
}
