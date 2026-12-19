import { useEffect, useState } from 'react';
import { listBranches, listRepositories, type RepoSummary, type StoredConnection } from '../../lib/githubAdmin';
import { inputClass, labelClass } from './ui';

export function useRepositories(token: string) {
  const [repos, setRepos] = useState<RepoSummary[]>([]);
  const [status, setStatus] = useState('Loading repositories…');
  useEffect(() => {
    const controller = new AbortController();
    listRepositories(token, controller.signal).then(items => {
      if (controller.signal.aborted) return;
      setRepos(items);
      setStatus(`${items.length} repositories visible to this token. Select a suggestion or enter owner/repository.`);
    }).catch(error => {
      if (!controller.signal.aborted) setStatus(`${error.message} Enter a repository manually.`);
    });
    return () => controller.abort();
  }, [token]);
  return {repos, status};
}

export default function RepositoryPicker({token, repos, initial, source = false}: {
  token: string; repos: RepoSummary[]; initial: StoredConnection; source?: boolean;
}) {
  const label = source ? 'Source' : 'Destination';
  const [name, setName] = useState(source ? '' : `${initial.owner}/${initial.repo}`);
  const [branch, setBranch] = useState(source ? 'main' : initial.branch);
  const [branches, setBranches] = useState<string[]>([]);
  const [warning, setWarning] = useState('');
  const repo = repos.find(item => item.full_name.toLowerCase() === name.trim().toLowerCase());
  useEffect(() => {
    setBranches([]);
    setWarning('');
    if (!repo) return;
    const controller = new AbortController();
    const [owner, project] = repo.full_name.split('/');
    listBranches(token, owner, project, controller.signal).then(items => {
      if (!controller.signal.aborted) setBranches(items.map(item => item.name));
    }).catch(() => {
      if (!controller.signal.aborted) setWarning('Could not list branches. Enter an existing branch.');
    });
    return () => controller.abort();
  }, [repo, token]);
  return <div className="grid gap-4 sm:grid-cols-2">
    <label className="grid gap-2">
      <span className={labelClass}>{label} · owner/repository</span>
      <input required autoComplete="off" className={inputClass} name={source ? 'source' : 'dest'} list={`${label}-repos`} value={name} onChange={event => {
        const value = event.target.value;
        setName(value);
        const match = repos.find(item => item.full_name.toLowerCase() === value.trim().toLowerCase());
        setBranch(match?.default_branch || 'main');
      }}/>
      <datalist id={`${label}-repos`}>{repos.map(item => <option key={item.full_name} value={item.full_name}>{item.private ? 'Private' : 'Public'} · {item.default_branch}</option>)}</datalist>
    </label>
    <label className="grid gap-2">
      <span className={labelClass}>{label} branch</span>
      <input required autoComplete="off" className={inputClass} name={source ? 'from' : 'branch'} list={`${label}-branches`} value={branch} onChange={event => setBranch(event.target.value)}/>
      <datalist id={`${label}-branches`}>{branches.map(item => <option key={item} value={item}/>)}</datalist>
    </label>
    {warning && <p role="status" className="text-amber-300">{warning}</p>}
  </div>;
}
