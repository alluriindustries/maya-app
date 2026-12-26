// Pure data logic for the offline iPhone app: merging synced changes, expense lists/totals, cash in hand.
// Kept free of browser APIs so it is tested in Node with the same rules the PC uses.

export const DECIMALS = { JPY: 0, KRW: 0 };
export const dec = (cur) => DECIMALS[cur] ?? 2;
export const PAYMENT_METHODS = ['cash', 'card', 'other'];

/** "1,234.50" → 123450. Same rules as the PC. */
export function parseAmount(input, cur, { allowZero = false } = {}) {
  const d = dec(cur);
  const s = String(input ?? '').trim().replace(/[,\s_]/g, '');
  const m = /^(\d{1,15})(?:\.(\d+))?$/.exec(s);
  if (!m) throw new Error(`Enter an amount like 1234.56${d === 0 ? ` (no decimals for ${cur})` : ''}`);
  if ((m[2] || '').length > d) throw new Error(`${cur} amounts allow at most ${d} decimal place${d === 1 ? '' : 's'}`);
  const minor = BigInt(m[1]) * 10n ** BigInt(d) + BigInt((m[2] || '').padEnd(d, '0') || '0');
  const v = Number(minor);
  if (!Number.isSafeInteger(v)) throw new Error('Amount is too large');
  if (v === 0 && !allowZero) throw new Error('Amount must be greater than zero');
  return v;
}

export function fmtPlain(minor, cur) {
  const d = dec(cur);
  const neg = minor < 0; const a = BigInt(Math.abs(minor));
  const p = 10n ** BigInt(d);
  const s = d ? `${a / p}.${String(a % p).padStart(d, '0')}` : String(a);
  return neg ? `-${s}` : s;
}

/** Is incoming at least as new as local? Ties are accepted so the PC's converted copy replaces the phone's own. */
export const atLeastAsNew = (incoming, local) => !local || incoming.updatedAt >= local.updatedAt;

/** Apply ops from other devices to the local replica. Returns the number of records that changed. */
export function mergeOps(data, ops) {
  let changed = 0;
  for (const op of ops || []) {
    if (op.t === 'expense' && op.uid && op.updatedAt) {
      const tomb = data.tombstones[op.uid];
      if (tomb && tomb >= op.updatedAt) continue;
      const local = data.expenses[op.uid];
      if (!atLeastAsNew(op, local)) continue;
      const { t, device, ...rec } = op;
      data.expenses[op.uid] = rec; changed++;
    } else if (op.t === 'expense.delete' && op.uid) {
      const local = data.expenses[op.uid];
      if (local && local.updatedAt > op.deletedAt) continue;
      if (local) { delete data.expenses[op.uid]; changed++; }
      if (!data.tombstones[op.uid] || data.tombstones[op.uid] < op.deletedAt) data.tombstones[op.uid] = op.deletedAt;
    } else if (op.t === 'cash' && op.uid && !data.cash[op.uid]) {
      const { t, ...rec } = op;
      data.cash[op.uid] = rec; changed++;
    }
  }
  return changed;
}

/** Base-currency amount, or null when the PC has not converted it yet. */
export function baseMinor(e, base) {
  if (e.currency === base) return e.amountMinor;
  if (e.baseCurrency === base && Number.isSafeInteger(e.baseAmountMinor)) return e.baseAmountMinor;
  return null;
}

export function decorate(e, cats = {}) {
  const color = e.categoryColor || cats[e.category]?.color || '#94a3b8';
  return {
    id: e.uid, uid: e.uid, date: e.date, currency: e.currency, amount: fmtPlain(e.amountMinor, e.currency), amount_minor: e.amountMinor,
    category: e.category, category_id: e.category, category_color: color, description: e.description || null, payment_method: e.paymentMethod || null,
    base_currency: e.baseCurrency || null, base_amount: Number.isSafeInteger(e.baseAmountMinor) && e.baseCurrency ? fmtPlain(e.baseAmountMinor, e.baseCurrency) : null,
    linked: !!e.linked, pending_sync: !!e._dirty, created_at: e.createdAt, updated_at: e.updatedAt,
  };
}

function filterRows(data, f = {}) {
  const q = f.q ? String(f.q).toLowerCase() : null;
  return Object.values(data.expenses).filter((e) => (!f.from || e.date >= f.from) && (!f.to || e.date <= f.to)
    && (!f.currency || e.currency === f.currency) && (!f.categoryId || e.category === f.categoryId)
    && (!f.paymentMethod || (f.paymentMethod === 'unspecified' ? !e.paymentMethod : e.paymentMethod === f.paymentMethod))
    && (!q || `${e.description || ''} ${e.category}`.toLowerCase().includes(q)));
}

export function list(data, f = {}) {
  const rows = filterRows(data, f);
  const dir = f.dir === 'asc' ? 1 : -1;
  const base = data.view?.baseCurrency || 'CAD';
  const key = { amount: (e) => baseMinor(e, base) ?? -1, category: (e) => e.category, currency: (e) => e.currency, original: (e) => e.amountMinor }[f.sort] || ((e) => e.date);
  rows.sort((a, b) => { const x = key(a); const y = key(b); return (x < y ? -1 : x > y ? 1 : (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0)) * dir; });
  const cats = catMap(data);
  const off = f.offset || 0;
  return { rows: rows.slice(off, off + Math.min(f.limit || 500, 5000)).map((e) => decorate(e, cats)), count: rows.length };
}

export const catMap = (data) => Object.fromEntries((data.view?.categories || []).map((c) => [c.name, c]));

function sum(rows, base) {
  let total = 0; let pending = 0;
  for (const e of rows) { const b = baseMinor(e, base); if (b === null) pending++; else total += b; }
  return { total, total_fmt: fmtPlain(total, base), count: rows.length, pending };
}

export function totals(data, f = {}, todayStr) {
  const base = data.view?.baseCurrency || 'CAD';
  const rows = filterRows(data, f);
  const all = Object.values(data.expenses);
  const inRange = (from, to) => all.filter((e) => e.date >= from && e.date <= to);
  const byCur = {}; const byCat = {};
  const cats = catMap(data);
  for (const e of rows) {
    (byCur[e.currency] ||= { currency: e.currency, total: 0, count: 0 }); byCur[e.currency].total += e.amountMinor; byCur[e.currency].count++;
    const c = (byCat[e.category] ||= { id: e.category, name: e.category, color: e.categoryColor || cats[e.category]?.color || '#94a3b8', total: 0, n: 0 });
    c.total += baseMinor(e, base) ?? 0; c.n++;
  }
  return {
    baseCurrency: base,
    filtered: sum(rows, base),
    month: sum(inRange(`${todayStr.slice(0, 7)}-01`, todayStr), base),
    year: sum(inRange(`${todayStr.slice(0, 4)}-01-01`, todayStr), base),
    all: sum(all, base),
    byCurrency: Object.values(byCur).sort((a, b) => b.total - a.total).map((r) => ({ ...r, total_fmt: fmtPlain(r.total, r.currency) })),
    byCategory: Object.values(byCat).sort((a, b) => b.total - a.total).map((r) => ({ ...r, total_fmt: fmtPlain(r.total, base) })),
  };
}

/** Cash in hand per currency — same rule as the PC: latest "set" is the starting point; later adds increase it, later cash expenses reduce it. */
export function cashSummary(data) {
  const entries = Object.values(data.cash);
  const curs = [...new Set(entries.map((c) => c.currency))].sort();
  const later = (x, set) => !set || x.date > set.date || (x.date === set.date && x.createdAt > set.createdAt);
  const wallets = curs.map((cur) => {
    const mine = entries.filter((c) => c.currency === cur);
    const set = mine.filter((c) => c.kind === 'set').sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? 1 : -1) : a.date < b.date ? 1 : -1))[0] || null;
    const added = mine.filter((c) => c.kind === 'add' && later(c, set)).reduce((s, c) => s + c.amountMinor, 0);
    const spentRows = Object.values(data.expenses).filter((e) => e.currency === cur && e.paymentMethod === 'cash' && later(e, set));
    const spent = spentRows.reduce((s, e) => s + e.amountMinor, 0);
    const start = set ? set.amountMinor : 0;
    const remaining = start + added - spent;
    return { currency: cur, startingAmount: fmtPlain(start, cur), startingDate: set?.date || null, added: fmtPlain(added, cur), spent: fmtPlain(spent, cur), spentCount: spentRows.length, remaining: fmtPlain(remaining, cur), remainingMinor: remaining, negative: remaining < 0 };
  });
  const untrackedMap = {};
  for (const e of Object.values(data.expenses)) if (e.paymentMethod === 'cash' && !curs.includes(e.currency)) { const u = (untrackedMap[e.currency] ||= { currency: e.currency, count: 0, n: 0 }); u.count++; u.n += e.amountMinor; }
  return { wallets, untracked: Object.values(untrackedMap).map((u) => ({ currency: u.currency, count: u.count, spent: fmtPlain(u.n, u.currency) })) };
}

export const emptyData = () => ({ expenses: {}, cash: {}, tombstones: {}, outbox: [], seen: {}, view: null, pendingLoanOps: {}, pendingHomeOps: {}, pendingTodoOps: {}, pendingNetOps: {}, pendingLedgerOps: {}, pendingHealthOps: {} });
