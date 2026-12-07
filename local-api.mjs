// The iPhone app's own "backend": answers the same requests as MAYA on the PC, from the local copy,
// and queues changes for the next sync. Works with no network at all.
import * as L from './logic.mjs';
import { syncRound } from './phone-sync.mjs';
import { randomId, decodeSetup } from './sync-core.mjs';

const BUILTIN = [['Groceries', '#22c55e'], ['Shopping', '#ec4899'], ['Dining', '#f97316'], ['Travel', '#06b6d4'], ['Healthcare', '#ef4444'], ['Utilities', '#eab308'],
  ['Housing', '#8b5cf6'], ['Entertainment', '#f43f5e'], ['Transportation', '#3b82f6'], ['Loan interest', '#a855f7'], ['Loan charges', '#64748b'], ['Other', '#94a3b8']];
const CODES = ['CAD', 'USD', 'INR', 'EUR', 'GBP', 'AUD', 'NZD', 'JPY', 'CNY', 'HKD', 'SGD', 'CHF', 'SEK', 'NOK', 'MXN', 'BRL', 'ZAR', 'KRW', 'SAR', 'MYR', 'IDR', 'TWD', 'TRY', 'PEN', 'AED', 'PHP', 'PKR'];

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
let lastStamp = 0;
const stamp = () => { let t = Date.now(); if (t <= lastStamp) t = lastStamp + 1; lastStamp = t; return new Date(t).toISOString(); };
const fail = (m) => { throw new Error(m); };

export function createLocalApi({ load, save, fetch }) {
  let data = null; let cfg = null;
  let syncing = null;
  const listeners = new Set();
  const emit = (e) => listeners.forEach((f) => { try { f(e); } catch { /* ignore */ } });
  const persist = () => save('data', data);

  async function init() {
    cfg = (await load('cfg')) || null;
    data = { ...L.emptyData(), ...((await load('data')) || {}) };
    return !!cfg;
  }

  async function setup(code) {
    const c = decodeSetup(code);
    cfg = { repo: c.repo, token: c.token, key: c.key, deviceId: `phone-${randomId(6)}` };
    data = L.emptyData();
    await save('cfg', cfg); await persist();
    return cfg;
  }
  async function forget() { cfg = null; data = L.emptyData(); await save('cfg', null); await persist(); }

  async function sync() {
    if (!cfg) fail('Not set up');
    if (syncing) return syncing;
    syncing = (async () => {
      emit({ type: 'sync', state: 'running' });
      try {
        const r = await syncRound(data, cfg, { fetch, save: persist });
        emit({ type: 'sync', state: 'ok', result: r });
        return r;
      } catch (e) {
        data.lastError = e.kind === 'offline' ? null : e.message; await persist();
        emit({ type: 'sync', state: e.kind === 'offline' ? 'offline' : 'error', error: e.message, kind: e.kind });
        throw e;
      } finally { syncing = null; }
    })();
    return syncing;
  }

  const base = () => data.view?.baseCurrency || 'CAD';
  const cats = () => (data.view?.categories?.length ? data.view.categories : BUILTIN.map(([name, color]) => ({ name, color, archived: false })));
  const catColor = (name) => cats().find((c) => c.name === name)?.color || '#6366f1';

  function queue(op) { data.outbox.push(op); }

  function validateExpense(p, existing) {
    const cur = String(p.currency || existing?.currency || '').toUpperCase();
    if (!CODES.includes(cur)) fail('Choose a currency');
    const date = p.date ?? existing?.date;
    if (!isDate(date)) fail('Enter a valid date');
    if (date > today()) fail('Expense date cannot be in the future');
    const amountMinor = p.amount !== undefined ? L.parseAmount(p.amount, cur) : existing.amountMinor;
    const category = p.categoryId ?? existing?.category;
    if (!category || !cats().some((c) => c.name === category)) fail('Choose an expense type');
    const paymentMethod = p.paymentMethod ?? existing?.paymentMethod ?? null;
    if (paymentMethod && !L.PAYMENT_METHODS.includes(paymentMethod)) fail('Choose how it was paid');
    const description = p.description !== undefined ? (String(p.description || '').trim().slice(0, 500) || null) : (existing?.description ?? null);
    return { currency: cur, date, amountMinor, category, paymentMethod, description };
  }

  function writeExpense(uid, v, existing) {
    const now = stamp();
    const moneySame = existing && existing.currency === v.currency && existing.amountMinor === v.amountMinor && existing.date === v.date;
    const rec = {
      uid, ...v, amount: L.fmtPlain(v.amountMinor, v.currency), categoryColor: catColor(v.category),
      ...(moneySame ? { baseCurrency: existing.baseCurrency, baseAmountMinor: existing.baseAmountMinor, fxRate: existing.fxRate, fxSource: existing.fxSource } : {}),
      createdAt: existing?.createdAt || now, updatedAt: now, _dirty: true,
    };
    data.expenses[uid] = rec;
    const { _dirty, baseCurrency, baseAmountMinor, fxRate, fxSource, ...op } = rec;
    queue({ t: 'expense', ...op, ...(fxSource === 'manual' && moneySame ? { fxSource, fxRate } : {}) });
    return L.decorate(rec, L.catMap(data));
  }

  function cashWrite(kind, p) {
    const cur = String(p.currency || '').toUpperCase();
    if (!CODES.includes(cur)) fail('Choose a currency');
    const date = p.date || today();
    if (!isDate(date) || date > today()) fail('Enter a valid date');
    const rec = { uid: `ph${randomId(12)}`, kind, currency: cur, date, amountMinor: L.parseAmount(p.amount, cur, { allowZero: kind === 'set' }), note: String(p.note || '').trim().slice(0, 200) || null, createdAt: stamp() };
    data.cash[rec.uid] = rec;
    queue({ t: 'cash', ...rec });
    return L.cashSummary(data);
  }

  const view = () => data.view || fail('Waiting for the first sync from your PC. Open MAYA on the PC once while online.');
  const done = async (r) => { await persist(); emit({ type: 'changed' }); kick(); return r; };
  let kickTimer = null;
  function kick() { clearTimeout(kickTimer); kickTimer = setTimeout(() => { sync().catch(() => {}); }, 1500); }

  const routes = {
    'mobile.me': () => ({ username: 'You', role: 'owner' }),
    'fin.settings': () => ({ baseCurrency: base() }),
    'fin.currencies': () => (data.view?.currencies?.length ? data.view.currencies : CODES.map((code) => ({ code }))),
    'exp.categories': () => cats().filter((c) => !c.archived).map((c) => ({ id: c.name, name: c.name, color: c.color })),
    'exp.list': (p) => L.list(data, p),
    'exp.totals': (p) => L.totals(data, p, today()),
    'exp.add': (p) => done(writeExpense(`ph${randomId(12)}`, validateExpense(p, null), null)),
    'exp.update': (p) => {
      const ex = data.expenses[p.id] || fail('Expense not found');
      if (ex.linked) fail('This expense comes from a loan payment. Change it on your PC.');
      return done(writeExpense(ex.uid, validateExpense(p, ex), ex));
    },
    'exp.remove': (p) => {
      const ex = data.expenses[p.id] || fail('Expense not found');
      if (ex.linked) fail('This expense comes from a loan payment. Change it on your PC.');
      const at = stamp();
      delete data.expenses[p.id]; data.tombstones[p.id] = at;
      data.outbox = data.outbox.filter((o) => o.uid !== p.id || o.t !== 'expense');
      queue({ t: 'expense.delete', uid: p.id, deletedAt: at });
      return done(true);
    },
    'cash.summary': () => L.cashSummary(data),
    'cash.add': (p) => done(cashWrite('add', p)),
    'cash.set': (p) => done(cashWrite('set', p)),
    'loan.overview': () => view().loans.overview,
    'loan.reminders': () => data.view?.loans?.reminders || [],
    'loan.get': (p) => {
      const d = view().loans.details[p.id] || fail('Loan not found');
      return { ...d, pending: Object.values(data.pendingLoanOps).filter((o) => o.loanId === p.id) };
    },
    'loan.addTxn': (p) => {
      const d = view().loans.details[p.id] || fail('Loan not found');
      if (d.loan.status !== 'active') fail('This loan is closed');
      if (p.type !== 'payment') fail('Only payments can be recorded on the phone');
      if (!isDate(p.date) || p.date > today()) fail('Enter a valid date');
      L.parseAmount(p.total, d.loan.currency);
      const op = { t: 'loan.txn', uid: `ph${randomId(12)}`, loanId: p.id, input: { type: 'payment', date: p.date, total: String(p.total).trim(), reference: p.reference || undefined } };
      data.pendingLoanOps[op.uid] = { uid: op.uid, loanId: p.id, loanName: d.loan.name, date: p.date, total: op.input.total, currency: d.loan.currency, createdAt: stamp() };
      queue(op);
      return done({ queued: true });
    },
    'jp.dashboard': () => data.view?.jobs || fail('Job Publisher summary arrives with the next sync from your PC.'),
  };

  async function api(channel, payload = {}) {
    if (!data) await init();
    const fn = routes[channel] || fail('Not available on the phone app');
    return fn(payload || {});
  }

  return {
    init, setup, forget, sync, api, on: (f) => { listeners.add(f); return () => listeners.delete(f); },
    status: () => ({ configured: !!cfg, repo: cfg?.repo, lastSyncAt: data?.lastSyncAt || null, lastError: data?.lastError || null, pending: data?.outbox.length || 0,
      pendingLoans: Object.keys(data?.pendingLoanOps || {}).length, viewAt: data?.view?.generatedAt || null, running: !!syncing }),
    _data: () => data,
  };
}
