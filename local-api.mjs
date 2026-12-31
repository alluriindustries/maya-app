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
    'jp.list': (p) => {
      const j = data.view?.jobs || fail('Job lists arrive with the next sync from your PC.');
      const l = j.lists?.[p.view] || fail('Update MAYA on your PC to see job lists on the phone.');
      return { ...l, items: l.items.map((i) => ({ ...i, postText: i.postId ? j.posts?.[i.postId] || null : null })) };
    },

    // Home Expenses: read from the PC's snapshot; changes are queued and applied by the PC (once), like loan payments.
    'home.view': () => {
      const v = view().home || fail('Update MAYA on your PC to see Home Expenses on the phone.');
      return { ...v, pending: Object.values(data.pendingHomeOps || {}) };
    },
    'home.billAdd': (p) => {
      const v = view().home || fail('Home Expenses not available yet');
      const type = v.types.find((t) => t.id === Number(p.typeId)) || fail('Choose a bill type');
      const cur = String(p.currency || base()).toUpperCase(); if (!CODES.includes(cur)) fail('Choose a currency');
      if (!isDate(p.billDate) || p.billDate > today()) fail('Enter a valid bill date');
      L.parseAmount(p.amount, cur);
      const input = { typeId: type.id, provider: String(p.provider || '').trim().slice(0, 80) || undefined, billDate: p.billDate, dueDate: p.dueDate || undefined, amount: String(p.amount).trim(), currency: cur,
        status: p.paid ? 'paid' : 'unpaid', paidDate: p.paid ? (p.paidDate || today()) : undefined, paymentMethod: p.paymentMethod || undefined, repeat: p.repeat || 'none', shared: !!p.shared };
      return queueHome({ t: 'home.bill', input }, { text: `${type.name}${input.provider ? ` (${input.provider})` : ''} · ${input.amount} ${cur}`, kind: 'bill' });
    },
    'home.billPaid': (p) => queueHome({ t: 'home.paid', billId: Number(p.id), paidDate: p.paidDate || today(), paymentMethod: p.paymentMethod || undefined }, { text: 'Bill marked paid', kind: 'paid', billId: Number(p.id) }),
    'home.rentAdd': (p) => {
      const v = view().home || fail('Home Expenses not available yet');
      const t = v.tenants.find((x) => x.id === Number(p.tenantId)) || fail('Choose a tenant');
      L.parseAmount(p.amount, t.currency);
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(p.period || '')) fail('Choose the rent month');
      return queueHome({ t: 'home.rent', input: { tenantId: t.id, amount: String(p.amount).trim(), period: p.period, date: p.date || today(), paymentMethod: p.paymentMethod || undefined } },
        { text: `Rent from ${t.name} for ${p.period}: ${p.amount} ${t.currency}`, kind: 'rent', tenantId: t.id, period: p.period });
    },
    // To-do: the PC's open tasks; changes made here are queued and applied by the PC (once), which reads the words.
    'todo.view': () => {
      const v = view().todo || fail('Update MAYA on your PC to see To-do on the phone.');
      const pend = Object.values(data.pendingTodoOps || {});
      const gone = new Set(pend.filter((p) => p.kind === 'done').map((p) => p.taskUid));
      const snoozed = new Set(pend.filter((p) => p.kind === 'snooze').map((p) => p.taskUid));
      const tmr = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
      const tasks = v.tasks.filter((t) => !gone.has(t.uid)).map((t) => (snoozed.has(t.uid) ? { ...t, due: tmr, waiting: true } : t));
      const doneHere = v.tasks.filter((t) => gone.has(t.uid)).map((t) => ({ ...t, done: true, waiting: true }));
      return { today: today(), tasks, done: [...doneHere, ...(v.doneToday || []), ...(v.loggedToday || []).map((l) => ({ title: l.title, done: true, repeatLabel: 'Repeating' }))],
        adding: pend.filter((p) => p.kind === 'add').map((p) => ({ uid: p.uid, title: p.text })), projects: v.projects || [], generatedAt: data.view.generatedAt };
    },
    'todo.add': (p) => {
      const text = String(p.text || '').trim().slice(0, 500);
      if (!text) fail('Type a task');
      return queueTodo({ t: 'todo.add', text }, { kind: 'add', text });
    },
    'todo.done': (p) => queueTodo({ t: 'todo.done', taskUid: String(p.uid) }, { kind: 'done', taskUid: String(p.uid), text: p.title || 'Task' }),
    'todo.snooze': (p) => queueTodo({ t: 'todo.snooze', taskUid: String(p.uid) }, { kind: 'snooze', taskUid: String(p.uid), text: p.title || 'Task' }),
    // Net worth: the PC's summary; items added here are queued and added by the PC (once).
    'networth.view': () => {
      const v = view().networth || fail('Update MAYA on your PC to see Net worth on the phone.');
      return { ...v, adding: Object.values(data.pendingNetOps || {}).map((p) => ({ uid: p.uid, name: p.text, kind: p.nwKind })), generatedAt: data.view.generatedAt };
    },
    'networth.add': (p) => {
      const KINDS = ['property', 'house', 'vehicle', 'gold', 'silver', 'fd', 'invest', 'trade', 'cash', 'other'];
      if (!KINDS.includes(p.kind)) fail('Choose what kind of thing this is');
      const name = String(p.name || '').trim().slice(0, 80);
      if (!name) fail('Give it a name');
      const input = { kind: p.kind, name };
      if (p.kind === 'gold' || p.kind === 'silver') {
        if (!/^\d{1,6}(\.\d{1,3})?$/.test(String(p.grams || '').trim()) || !(Number(p.grams) > 0)) fail('Enter the weight in grams, like 120 or 12.5');
        input.grams = String(p.grams).trim(); input.purity = Number(p.purity) || (p.kind === 'gold' ? 22 : 999);
      } else if (p.kind === 'fd') {
        Object.assign(input, { amount: String(p.amount || '').trim(), rate: String(p.rate || '').trim(), start: p.start, maturity: p.maturity });
        if (!input.amount || !input.rate || !input.start || !input.maturity) fail('Enter the amount, rate, start and maturity dates');
      } else {
        if (!/^\d[\d,]*(\.\d{1,2})?$/.test(String(p.value || '').trim())) fail('Enter what it is worth today');
        input.value = String(p.value).trim().replace(/,/g, '');
      }
      const uid = `ph${randomId(12)}`;
      data.pendingNetOps ||= {};
      data.pendingNetOps[uid] = { uid, todo: true, text: name, nwKind: p.kind, createdAt: stamp() };
      queue({ uid, t: 'networth.add', input });
      return done({ queued: true });
    },
    // Health: meals and blood pressure. The PC keeps them; entries added here are worked out on the phone at once
    // (the same nutrition engine) and added by the PC once.
    'health.view': () => {
      const v = view().health || fail('Update MAYA on your PC to use meals and blood pressure on the phone.');
      const ops = Object.values(data.pendingHealthOps || {});
      const water = ops.filter((x) => x.t === 'water.add');
      const edits = Object.fromEntries(ops.filter((x) => x.t === 'meal.update' || x.t === 'meal.delete').map((x) => [x.mealUid, x]));
      const targets = Object.fromEntries(ops.filter((x) => x.t === 'nutrition.target').map((x) => [x.key, x.value]));
      // foods saved on this phone (label, scan, recipe) count at once, before the PC has them
      const newFoods = ops.filter((x) => x.t === 'food.label' || x.t === 'food.recipe').map((x) => ({ ...x.food, pending: true }));
      const meals = v.meals ? { ...v.meals, foods: [...(v.meals.foods || []).filter((f) => !newFoods.some((n) => n.name.toLowerCase() === f.name.toLowerCase())), ...newFoods] } : v.meals;
      return { ...v, meals, pendingFoods: newFoods, pendingWater: water, pendingEdits: edits, pendingTargets: targets, pendingMeals: ops.filter((x) => x.t === 'meal.add'), pendingBp: Object.values(data.pendingHealthOps || {}).filter((x) => x.t === 'bp.add'), generatedAt: data.view.generatedAt };
    },
    'meal.add': (p) => {
      const text = String(p.text || '').trim().slice(0, 1000); if (text.length < 2) fail('Say or type what you had');
      const day = /^\d{4}-\d{2}-\d{2}$/.test(p.date || '') ? p.date : new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      const time = /^\d{2}:\d{2}$/.test(p.time || '') ? p.time : null;
      const uid = `ph${randomId(12)}`;
      data.pendingHealthOps ||= {};
      data.pendingHealthOps[uid] = { uid, todo: true, t: 'meal.add', text, date: day, time, createdAt: stamp() };
      queue({ uid, t: 'meal.add', input: { text, date: day, time: time || undefined } });
      return done({ queued: true });
    },
    // Change or delete a meal: one the PC already has is queued by its uid; one still waiting here is changed in place.
    'meal.update': (p) => {
      const text = String(p.text || '').trim().slice(0, 1000); if (text.length < 2) fail('Say or type what you had');
      const time = /^\d{2}:\d{2}$/.test(p.time || '') ? p.time : null;
      const mine = data.pendingHealthOps?.[p.uid];
      if (mine && mine.t === 'meal.add') {
        mine.text = text; mine.time = time;
        const op = data.outbox.find((o) => o.uid === p.uid); if (op) op.input = { ...op.input, text, time: time || undefined };
        return done({ queued: true });
      }
      if (!/^[A-Za-z0-9_-]{4,40}$/.test(String(p.uid || ''))) fail('Choose a meal');
      const uid = `ph${randomId(12)}`; data.pendingHealthOps ||= {};
      data.pendingHealthOps[uid] = { uid, todo: true, t: 'meal.update', mealUid: p.uid, text, time, createdAt: stamp() };
      queue({ uid, t: 'meal.update', input: { mealUid: p.uid, text, time } });
      return done({ queued: true });
    },
    'meal.delete': (p) => {
      const mine = data.pendingHealthOps?.[p.uid];
      if (mine && mine.t === 'meal.add') { delete data.pendingHealthOps[p.uid]; data.outbox = data.outbox.filter((o) => o.uid !== p.uid); return done({ queued: true }); }
      if (!/^[A-Za-z0-9_-]{4,40}$/.test(String(p.uid || ''))) fail('Choose a meal');
      const uid = `ph${randomId(12)}`; data.pendingHealthOps ||= {};
      data.pendingHealthOps[uid] = { uid, todo: true, t: 'meal.delete', mealUid: p.uid, createdAt: stamp() };
      queue({ uid, t: 'meal.delete', input: { mealUid: p.uid } });
      return done({ queued: true });
    },
    // A food from a Nutrition Facts label (typed in, or filled in by a barcode scan), or your recipe: worked out here with
    // the same engine as the PC, so meals can use it at once; the PC saves it once.
    'food.label': (p) => {
      const N = globalThis.MayaNutrition || fail('Update the app to add foods on the phone');
      const input = { name: String(p.name || '').slice(0, 60), aliases: String(p.aliases || '').slice(0, 400), servingText: String(p.servingText || '').slice(0, 60), servingG: p.servingG, per: {}, barcode: /^\d{8,14}$/.test(String(p.barcode || '')) ? String(p.barcode) : null };
      for (const [k] of N.LABEL_FIELDS) if (p.per && p.per[k] !== undefined && p.per[k] !== '') input.per[k] = String(p.per[k]).trim();
      let food; try { food = N.labelToFood({ ...input, aliases: [...input.aliases.split(','), input.name].map((a) => a.trim().toLowerCase()).filter(Boolean), source: input.barcode ? 'scan' : 'label' }); } catch (e) { fail(e.message); }
      const uid = `ph${randomId(12)}`; data.pendingHealthOps ||= {};
      data.pendingHealthOps[uid] = { uid, todo: true, t: 'food.label', food, createdAt: stamp() };
      queue({ uid, t: 'food.label', input });
      return done({ queued: true, food });
    },
    'food.recipe': (p) => {
      const N = globalThis.MayaNutrition || fail('Update the app to add recipes on the phone');
      const input = { name: String(p.name || '').slice(0, 60), aliases: String(p.aliases || '').slice(0, 400), ingredients: String(p.ingredients || '').slice(0, 2000), servings: p.servings, servingName: String(p.servingName || 'serving').slice(0, 30), cookedG: p.cookedG || null };
      const foods = view().health?.meals?.foods || [];
      let r; try { r = N.recipeToFood({ ...input, aliases: input.aliases.split(',').map((a) => a.trim().toLowerCase()).filter(Boolean), custom: foods }); } catch (e) { fail(e.message); }
      const uid = `ph${randomId(12)}`; data.pendingHealthOps ||= {};
      data.pendingHealthOps[uid] = { uid, todo: true, t: 'food.recipe', food: r.food, createdAt: stamp() };
      queue({ uid, t: 'food.recipe', input });
      return done({ queued: true, food: r.food, perServing: r.perServing });
    },
    'water.add': (p) => {
      const ml = Math.round(Number(p.ml)); if (!(ml >= 25 && ml <= 5000)) fail('Enter how much, 25 to 5000 ml');
      const day = /^\d{4}-\d{2}-\d{2}$/.test(p.date || '') ? p.date : new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      const uid = `ph${randomId(12)}`; data.pendingHealthOps ||= {};
      data.pendingHealthOps[uid] = { uid, todo: true, t: 'water.add', date: day, ml, createdAt: stamp() };
      queue({ uid, t: 'water.add', input: { ml, date: day } });
      return done({ queued: true });
    },
    'water.undo': () => {
      const last = Object.values(data.pendingHealthOps || {}).filter((x) => x.t === 'water.add').sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];
      if (!last) fail('Only water added on this phone and not yet on your PC can be undone here');
      delete data.pendingHealthOps[last.uid]; data.outbox = data.outbox.filter((o) => o.uid !== last.uid); return done({ queued: true });
    },
    'nutrition.target': (p) => {
      const key = String(p.key || ''); if (!/^[a-zA-Z0-9]{1,12}$/.test(key)) fail('Choose a nutrient');
      const value = p.value === '' || p.value == null ? null : Number(p.value);
      if (value !== null && !(value > 0 && value <= 100000)) fail('Enter a number above 0, or leave it empty for the usual amount');
      for (const [k, x] of Object.entries(data.pendingHealthOps || {})) if (x.t === 'nutrition.target' && x.key === key) { delete data.pendingHealthOps[k]; data.outbox = data.outbox.filter((o) => o.uid !== k); }
      const uid = `ph${randomId(12)}`; data.pendingHealthOps ||= {};
      data.pendingHealthOps[uid] = { uid, todo: true, t: 'nutrition.target', key, value, createdAt: stamp() };
      queue({ uid, t: 'nutrition.target', input: { key, value } });
      return done({ queued: true });
    },
    'bp.add': (p) => {
      const sys = Number(p.sys); const dia = Number(p.dia); const pulse = p.pulse === '' || p.pulse == null ? null : Number(p.pulse);
      if (!Number.isInteger(sys) || sys < 60 || sys > 260) fail('Enter the top number (60–260)');
      if (!Number.isInteger(dia) || dia < 30 || dia > 160 || dia >= sys) fail('Enter the bottom number (30–160, lower than the top)');
      if (pulse !== null && (!Number.isInteger(pulse) || pulse < 25 || pulse > 240)) fail('Enter the pulse (25–240) or leave it empty');
      const day = /^\d{4}-\d{2}-\d{2}$/.test(p.date || '') ? p.date : new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      const time = /^\d{2}:\d{2}$/.test(p.time || '') ? p.time : null;
      const uid = `ph${randomId(12)}`;
      data.pendingHealthOps ||= {};
      data.pendingHealthOps[uid] = { uid, todo: true, t: 'bp.add', date: day, time, sys, dia, pulse, createdAt: stamp() };
      queue({ uid, t: 'bp.add', input: { date: day, time: time || undefined, sys, dia, pulse: pulse ?? undefined, note: String(p.note || '').trim().slice(0, 200) || undefined } });
      return done({ queued: true });
    },
    // Private ledger: the PC's copy; entries added here are queued and added by the PC (once).
    'ledger.view': () => {
      const v = view().ledger || fail('Update MAYA on your PC to see the private ledger on the phone.');
      const ops = Object.values(data.pendingLedgerOps || {});
      const flips = Object.fromEntries(ops.filter((x) => x.inc).map((x) => [x.entryUid, x.included]));
      // Ticks changed here count at once; the PC confirms them on the next sync.
      const entries = v.entries.map((e) => (e.uid in flips ? { ...e, included: flips[e.uid], waiting: true } : e));
      let borrowed = 0; let paid = 0; let owing = 0; const asc = [...entries].reverse().map((e) => {
        if (e.included !== false) { if (e.kind === 'borrowed') { borrowed += e.cad.minor; owing += e.cad.minor; } else { paid += e.cad.minor; owing -= e.cad.minor; } }
        return { ...e, owing: { ...e.owing, minor: owing, fmt: (owing / 100).toFixed(2) } };
      });
      const m = (minor) => ({ minor, fmt: (minor / 100).toFixed(2), currency: 'CAD' });
      return { ...v, entries: asc.reverse(), borrowed: m(borrowed), paid: m(paid), owing: m(owing), leftOut: entries.filter((e) => e.included === false).length,
        adding: ops.filter((x) => !x.inc), generatedAt: data.view.generatedAt };
    },
    'ledger.include': (p) => {
      const entryUid = String(p.uid || ''); if (!/^[A-Za-z0-9_-]{4,40}$/.test(entryUid)) fail('Choose an entry');
      data.pendingLedgerOps ||= {};
      for (const [k, x] of Object.entries(data.pendingLedgerOps)) if (x.inc && x.entryUid === entryUid) { delete data.pendingLedgerOps[k]; data.outbox = data.outbox.filter((o) => o.uid !== k); }
      const pc = (view().ledger?.entries || []).find((e) => e.uid === entryUid);
      if (pc && (pc.included !== false) === !!p.included) return done({ queued: false }); // back to what the PC has
      const uid = `ph${randomId(12)}`;
      data.pendingLedgerOps[uid] = { uid, todo: true, inc: true, entryUid, included: !!p.included, createdAt: stamp() };
      queue({ uid, t: 'ledger.include', input: { entryUid, included: !!p.included } });
      return done({ queued: true });
    },
    'ledger.add': (p) => {
      if (!['borrowed', 'paid'].includes(p.kind)) fail('Choose Borrowed or Paid back');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date || '')) fail('Choose the date');
      const currency = String(p.currency || 'CAD').toUpperCase();
      const amount = String(p.amount || '').trim().replace(/,/g, '');
      if (!/^\d{1,12}(\.\d{1,2})?$/.test(amount) || !(Number(amount) > 0)) fail('Enter the amount, like 3000 or 250.50');
      const input = { kind: p.kind, date: p.date, currency, amount, note: String(p.note || '').trim().slice(0, 300) || undefined };
      if (currency !== 'CAD') {
        const rate = String(p.rate || '').trim().replace(/,/g, '');
        if (!/^\d{1,9}(\.\d{1,8})?$/.test(rate) || !(Number(rate) > 0)) fail(`Enter the rate you agreed for ${currency}`);
        Object.assign(input, { rate, rateDir: p.rateDir === 'cad_per_unit' ? 'cad_per_unit' : 'units_per_cad' });
      }
      const uid = `ph${randomId(12)}`;
      data.pendingLedgerOps ||= {};
      data.pendingLedgerOps[uid] = { uid, todo: true, kind: p.kind, date: p.date, amount, currency, createdAt: stamp() };
      queue({ uid, t: 'ledger.add', input });
      return done({ queued: true });
    },
    'home.shareSet': (p) => queueHome({ t: 'home.share', chargeId: Number(p.id), status: p.status }, { text: `Tenant share marked ${p.status}`, kind: 'share', chargeId: Number(p.id), status: p.status }),
  };

  function queueHome(op, info) {
    const uid = `ph${randomId(12)}`;
    data.pendingHomeOps ||= {};
    data.pendingHomeOps[uid] = { uid, ...info, loanName: info.text, createdAt: stamp() };
    queue({ uid, ...op });
    return done({ queued: true });
  }

  function queueTodo(op, info) {
    const uid = `ph${randomId(12)}`;
    data.pendingTodoOps ||= {};
    data.pendingTodoOps[uid] = { uid, todo: true, ...info, createdAt: stamp() };
    queue({ uid, ...op });
    return done({ queued: true });
  }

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
