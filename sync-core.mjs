// MAYA sync protocol — shared by the Windows app (Node) and the iPhone app (browser).
// Data is end-to-end encrypted (AES-256-GCM) on the device before it is written to a private GitHub repository.
// GitHub only ever stores ciphertext; the key travels from PC to phone through the setup QR code.
//
// Repository layout:
//   log/<deviceId>/<timestamp>-<rand>.enc   append-only batches of changes written by one device
//   views/pc.enc                            latest read-only snapshot published by the PC (loans, reminders, jobs…)

const te = new TextEncoder();
const td = new TextDecoder();
const subtle = () => globalThis.crypto.subtle;

export function b64encode(bytes) {
  let s = ''; const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export function b64decode(str) {
  const s = atob(String(str).replace(/\s+/g, ''));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
export const b64url = (bytes) => b64encode(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const fromB64url = (s) => b64decode(String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4));

export function randomId(bytes = 12) { return b64url(globalThis.crypto.getRandomValues(new Uint8Array(bytes))); }
export function newKey() { return b64url(globalThis.crypto.getRandomValues(new Uint8Array(32))); }

async function importKey(keyB64url) {
  const raw = fromB64url(keyB64url);
  if (raw.length !== 32) throw new Error('Invalid sync key');
  return subtle().importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

/** Encrypt a JSON-serialisable value → base64 text envelope. */
export async function seal(keyB64url, value, aad = 'maya-sync-v1') {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(aad) }, await importKey(keyB64url), te.encode(JSON.stringify(value)));
  return JSON.stringify({ v: 1, iv: b64encode(iv), ct: b64encode(new Uint8Array(ct)) });
}

export async function open(keyB64url, text, aad = 'maya-sync-v1') {
  let env;
  try { env = JSON.parse(text); } catch { throw new Error('Sync file is not readable'); }
  if (env?.v !== 1) throw new Error('Unsupported sync file version');
  try {
    const pt = await subtle().decrypt({ name: 'AES-GCM', iv: b64decode(env.iv), additionalData: te.encode(aad) }, await importKey(keyB64url), b64decode(env.ct));
    return JSON.parse(td.decode(pt));
  } catch { throw new Error('Could not decrypt sync data (wrong key or tampered file)'); }
}

/** Setup code carried by the QR code: "m1~owner/repo~accessKey~encryptionKey". Kept short so the QR code scans easily. */
export function encodeSetup({ repo, token, key }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '') || !/^[\w-]+$/.test(token || '') || !/^[\w-]{43}$/.test(key || '')) throw new Error('Cannot make a setup code from these values');
  return `m1~${repo}~${token}~${key}`;
}
export function decodeSetup(code) {
  let c = String(code || '').trim();
  try { c = decodeURIComponent(c); } catch { /* keep as is */ }
  c = c.replace(/^.*#setup=/, '').replace(/\s+/g, '');
  const m = /^m1~([\w.-]+\/[\w.-]+)~([\w-]{20,255})~([\w-]{43})$/.exec(c);
  if (!m) throw new Error('This is not a MAYA setup code');
  return { v: 1, repo: m[1], token: m[2], key: m[3] };
}

export class SyncError extends Error {
  constructor(kind, message, status) { super(message); this.kind = kind; this.status = status; this.code = `SYNC_${kind.toUpperCase()}`; }
}

/** Minimal GitHub REST client for the sync repository. */
export function githubStore({ repo, token, fetch: f = globalThis.fetch.bind(globalThis), api = 'https://api.github.com', branch = null }) {
  const [owner, name] = repo.split('/');
  const base = `${api}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
  let br = branch;
  async function call(method, path, body) {
    let res;
    try {
      res = await f(`${base}${path}`, {
        method,
        headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', ...(body ? { 'content-type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) { throw new SyncError('offline', 'Cannot reach GitHub (offline?)'); }
    const text = await res.text();
    let json = null; try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    if (res.status === 401) throw new SyncError('auth', 'The sync access key was rejected (expired or revoked).', 401);
    if (res.status === 403 && /rate limit/i.test(json?.message || '')) throw new SyncError('rate', 'GitHub rate limit reached; sync will retry later.', 403);
    if (res.status === 403) throw new SyncError('permission', 'The sync access key does not have permission for this repository (needs Contents: Read and write).', 403);
    if (res.status === 404 && path === '') throw new SyncError('repo', `Repository ${repo} not found, or the key cannot see it.`, 404);
    return { status: res.status, json };
  }
  async function branchName() {
    if (br) return br;
    const r = await call('GET', '');
    if (r.status !== 200) throw new SyncError('repo', `Repository ${repo} is not accessible (HTTP ${r.status}).`, r.status);
    br = r.json.default_branch || 'main';
    return br;
  }
  return {
    repo,
    async check() { const r = await call('GET', ''); if (r.status !== 200) throw new SyncError('repo', `Repository ${repo} is not accessible (HTTP ${r.status}).`, r.status); if (!r.json.private) throw new SyncError('public', `Repository ${repo} is public. Use a private repository for sync.`); br = r.json.default_branch || 'main'; return r.json; },
    /** All file paths (with blob sha) in the repo. Empty repository → []. */
    async list() {
      const b = await branchName();
      const r = await call('GET', `/git/trees/${encodeURIComponent(b)}?recursive=1`);
      if (r.status === 409 || r.status === 404) return []; // empty repository / branch not created yet
      if (r.status !== 200) throw new SyncError('http', `GitHub returned HTTP ${r.status} listing files`, r.status);
      if (r.json.truncated) throw new SyncError('size', 'Sync repository is too large to list; compaction needed.');
      return (r.json.tree || []).filter((t) => t.type === 'blob').map((t) => ({ path: t.path, sha: t.sha, size: t.size }));
    },
    async readBlob(sha) {
      const r = await call('GET', `/git/blobs/${sha}`);
      if (r.status !== 200) throw new SyncError('http', `GitHub returned HTTP ${r.status} reading a file`, r.status);
      return td.decode(b64decode(r.json.content));
    },
    /** Create or replace a file. Pass sha to replace. Retries once on a concurrent-update conflict. */
    async write(path, text, message, sha = undefined) { return this.writeBytes(path, te.encode(text), message, sha); },
    async writeBytes(path, bytes, message, sha = undefined) {
      const body = { message, content: b64encode(bytes), ...(sha ? { sha } : {}), ...(br ? { branch: br } : {}) };
      let r = await call('PUT', `/contents/${path.split('/').map(encodeURIComponent).join('/')}`, body);
      if (r.status === 409 || r.status === 422) {
        await new Promise((res) => setTimeout(res, 800));
        if (sha !== undefined) { const cur = await call('GET', `/contents/${path.split('/').map(encodeURIComponent).join('/')}`); if (cur.status === 200) body.sha = cur.json.sha; }
        r = await call('PUT', `/contents/${path.split('/').map(encodeURIComponent).join('/')}`, body);
      }
      if (r.status !== 200 && r.status !== 201) throw new SyncError('http', `GitHub returned HTTP ${r.status} saving ${path}: ${r.json?.message || ''}`, r.status);
      return r.json.content?.sha;
    },
    async remove(path, sha, message = 'MAYA: remove file') {
      const r = await call('DELETE', `/contents/${path.split('/').map(encodeURIComponent).join('/')}`, { message, sha, ...(br ? { branch: br } : {}) });
      if (r.status !== 200 && r.status !== 404) throw new SyncError('http', `GitHub returned HTTP ${r.status} removing ${path}`, r.status);
      return true;
    },
  };
}

export const logPath = (deviceId) => `log/${deviceId}/${new Date().toISOString().replace(/[-:.TZ]/g, '')}-${randomId(4)}.enc`;
export const VIEW_PATH = 'views/pc.enc';

/** Last-writer-wins comparison for records carrying updatedAt + deviceId. */
export function newer(a, b) {
  if (!b) return true;
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt;
  return String(a.deviceId || '') > String(b.deviceId || '');
}
