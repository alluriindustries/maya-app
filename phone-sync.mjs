// One sync round on the phone: send queued changes, read the PC's changes and snapshot. Browser + Node (tests).
import { githubStore, seal, open, logPath, VIEW_PATH } from './sync-core.mjs';
import { mergeOps } from './logic.mjs';

/**
 * @param data  local replica (mutated)
 * @param cfg   { repo, token, key, deviceId }
 * @returns { pushed, pulledFiles, changed, viewUpdated, loanResults }
 */
export async function syncRound(data, cfg, { fetch = globalThis.fetch.bind(globalThis), save = async () => {} } = {}) {
  const store = githubStore({ repo: cfg.repo, token: cfg.token, fetch });
  const me = cfg.deviceId;

  // 1. Send queued changes first, so the PC gets them as soon as possible.
  let pushed = 0;
  if (data.outbox.length) {
    const ops = data.outbox.slice();
    const path = logPath(me);
    await store.write(path, await seal(cfg.key, { v: 1, device: me, createdAt: new Date().toISOString(), ops }), 'MAYA phone sync');
    data.seen[path] = 1;
    data.outbox.splice(0, ops.length);
    for (const op of ops) if (op.t === 'expense' && data.expenses[op.uid]?.updatedAt === op.updatedAt) delete data.expenses[op.uid]._dirty;
    pushed = ops.length;
    await save();
  }

  // 2. Read new change files from the PC (and any other device).
  const files = await store.list();
  const incoming = files.filter((f) => f.path.startsWith('log/') && f.path.endsWith('.enc') && !f.path.startsWith(`log/${me}/`) && !data.seen[f.path])
    .sort((a, b) => a.path.split('/')[2].localeCompare(b.path.split('/')[2]));
  let changed = 0; let unreadable = 0;
  for (const f of incoming) {
    try {
      const batch = await open(cfg.key, await store.readBlob(f.sha));
      changed += mergeOps(data, batch.ops);
    } catch (e) { if (e.kind) throw e; unreadable++; }
    data.seen[f.path] = 1;
  }

  // 3. Snapshot of loans, reminders, categories and jobs.
  let viewUpdated = false;
  const vf = files.find((f) => f.path === VIEW_PATH);
  if (vf && vf.sha !== data.viewSha) {
    data.view = await open(cfg.key, await store.readBlob(vf.sha));
    data.viewSha = vf.sha; viewUpdated = true;
  }

  // 4. Results of loan payments recorded on the phone.
  const loanResults = [];
  const applied = Object.fromEntries((data.view?.appliedOps || []).map((o) => [o.uid, o]));
  for (const bucket of ['pendingLoanOps', 'pendingHomeOps', 'pendingTodoOps', 'pendingNetOps', 'pendingLedgerOps', 'pendingHealthOps']) {
    data[bucket] ||= {};
    for (const [uid, p] of Object.entries(data[bucket])) {
      if (applied[uid] && !data.outbox.some((o) => o.uid === uid)) { loanResults.push({ ...p, ...applied[uid] }); delete data[bucket][uid]; }
    }
  }
  data.lastSyncAt = new Date().toISOString();
  data.lastError = null;
  await save();
  return { pushed, pulledFiles: incoming.length, changed, viewUpdated, loanResults, unreadable };
}
