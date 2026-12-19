import { readTextFile, type CommitOp, type GitHubSnapshot, type StoredConnection } from './githubAdmin';

const reserved = new Set(['admin', 'analytics', 'collect', 'health', 'site-config', 'index']);
export function endpointPath(value: string, snapshot: GitHubSnapshot) {
  const route = value.trim().replace(/^\/?api\//, '').replace(/^\//, '').replace(/\.m?js$/, '');
  const parts = route.split('/');
  if (route.length > 120 || !parts.every(part => /^[a-z0-9][a-z0-9_-]*$/.test(part)) || reserved.has(parts[0]) || parts.includes('index')) {
    throw Error('Choose an unreserved route with lowercase letters, numbers, hyphens or underscores, e.g. tools/hello.');
  }
  const base = `api/${route}`;
  if (snapshot.entries.some(({path}) => {
    const name = path.toLowerCase().replace(/\.(?:[cm]?[jt]s|py|go|rb)$/, '').replace(/\/index$/, '');
    return name === base || name.startsWith(`${base}.mjs/`);
  })) throw Error('This endpoint already exists. Use Repository files to edit it.');
  return `${base}.mjs`;
}

export function parseModules(input: string) {
  const specs = input.trim().split(/[\s,]+/).filter(Boolean);
  const seen = new Set<string>();
  if (specs.length > 20) throw Error('Add up to 20 modules at a time.');
  return specs.map(spec => {
    const match = /^((?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*)(?:@(\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?))?$/.exec(spec);
    if (!match || match[1].length > 214 || ['constructor', 'prototype', 'node_modules', 'favicon.ico'].includes(match[1])) {
      throw Error(`Invalid module: ${spec}. Enter a public npm name or name@1.2.3.`);
    }
    const [, name, version] = match;
    if (seen.has(name)) throw Error(`Duplicate module: ${name}`);
    seen.add(name);
    return {name, version};
  });
}

export async function prepareEndpoint(token: string, connection: StoredConnection, snapshot: GitHubSnapshot,
  route: string, code: string, modules: string, lock?: File) {
  const path = endpointPath(route, snapshot);
  if (!code.trim() || code.includes('\0') || new Blob([code]).size > 1024 * 1024) throw Error('Provide a UTF-8 JavaScript module up to 1 MiB.');
  if (!/\bexport\s+(?:default\b|(?:async\s+)?(?:function|const)\s+(?:GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\b)/.test(code)) {
    throw Error('Export a default Vercel handler or named HTTP method such as GET. Do not start a listening server.');
  }
  const ops: CommitOp[] = [{op: 'write', path, content: code}];
  const specs = parseModules(modules);
  const additions: string[] = [];
  if (specs.length) {
    const raw = await readTextFile(token, connection, snapshot, 'package.json');
    const manifest = JSON.parse(raw);
    manifest.dependencies ??= {};
    for (const {name, version} of specs) {
      if (Object.prototype.hasOwnProperty.call(manifest.dependencies, name)) {
        if (version && manifest.dependencies[name] !== version) throw Error(`${name} already uses ${manifest.dependencies[name]}. Existing versions cannot be changed here.`);
        continue;
      }
      if (['devDependencies','optionalDependencies','peerDependencies'].some(key => Object.prototype.hasOwnProperty.call(manifest[key] ?? {}, name))) {
        throw Error(`${name} is already declared elsewhere in package.json.`);
      }
      // Registry lookups never receive the GitHub token, repository name or code.
      const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(name)}/${version || 'latest'}`, {
        credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw Error(`Cannot verify ${name} on npm (${response.status}).`);
      const data = await response.json();
      if (data.name !== name || !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(data.version) || (version && version !== data.version)) {
        throw Error(`Unexpected registry response for ${name}.`);
      }
      manifest.dependencies[name] = data.version;
      additions.push(`${name}@${data.version}`);
    }
    if (additions.length) {
      const indent = raw.match(/\n([ \t]+)"/)?.[1] ?? '  ';
      ops.push({op: 'write', path: 'package.json', content: JSON.stringify(manifest, null, indent) + '\n'});
      if (lock) {
        const content = await lock.text();
        const root = JSON.parse(content).packages?.[''];
        for (const key of ['dependencies','devDependencies','optionalDependencies']) {
          const sorted = (obj: Record<string,string>) => JSON.stringify(Object.entries(obj ?? {}).sort());
          if (!root || sorted(root[key]) !== sorted(manifest[key])) throw Error('Lockfile does not match the proposed dependencies.');
        }
        ops.push({op: 'write', path: 'package-lock.json', content});
      }
    }
  }
  if (lock && !additions.length) throw Error('A lockfile is only needed when adding new dependencies.');
  return {path, ops, additions};
}
