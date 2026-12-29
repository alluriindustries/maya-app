// MAYA for iPhone — works offline with its own copy of your data and syncs, end-to-end encrypted,
// through your private GitHub repository. Text-only DOM (no innerHTML).
import { createLocalApi } from './local-api.mjs';
import { kvGet, kvSet, persist } from './db.mjs';
import { APP_VERSION } from './version.mjs';
import { soundAdd, soundDone, soundsOn, setSounds } from './sounds.mjs';
import { ledgerPhoneView as ledgerScreen, cad } from './ledger.mjs';
import { healthPhoneView, healthCard } from './health.mjs';
const app = document.getElementById('app');
const sheetRoot = document.getElementById('sheet-root');
const SVGNS = 'http://www.w3.org/2000/svg';

function h(tag, attrs = {}, ...kids) {
  const svg = ['svg', 'path', 'circle', 'g', 'rect', 'line'].includes(tag);
  const el = svg ? document.createElementNS(SVGNS, tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.setAttribute('class', v);
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'value' && !svg) continue; // set as a property below: a <textarea> or <select> ignores the attribute
    else if (!svg && k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  if (!svg && attrs && attrs.value !== undefined && attrs.value !== null && attrs.value !== false && 'value' in el) el.value = String(attrs.value);
  return el;
}
const clear = (el) => { el.replaceChildren(); return el; };
const put = (el, ...kids) => el.append(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
function toast(msg) { const t = document.getElementById('toast'); const d = h('div', { text: msg }); t.replaceChildren(d); setTimeout(() => d.remove(), 3200); }

// ---------------------------------------------------------------- local data + sync
const local = createLocalApi({ load: kvGet, save: kvSet });
const api = (channel, payload) => local.api(channel, payload);
const syncState = { state: 'idle', error: null };
local.on((e) => {
  if (e.type === 'sync') {
    syncState.state = e.state; syncState.error = e.error || null;
    drawSyncChip();
    if (e.state === 'ok') {
      for (const r of (e.result.loanResults || []).filter((x) => !(x.todo && x.ok))) toast(r.todo ? `${r.text}: not saved on your PC (${r.message})` : r.kind ? `${r.text}: ${r.ok ? 'saved on your PC' : `not saved (${r.message})`}` : r.ok ? `Payment for ${r.loanName} recorded on your PC` : `Payment for ${r.loanName} was not recorded: ${r.message}`);
      if (e.result.changed || e.result.viewUpdated || (e.result.loanResults || []).length) render(true);
    }
  }
});
async function syncNow(manual = false) {
  try { await local.sync(); if (manual) toast('Up to date'); } catch (e) { if (manual) toast(e.kind === 'offline' ? 'You are offline. Changes are saved on this phone and sync later.' : e.message); }
}

// ---------------------------------------------------------------- formatting
const CAT_ICON = { Groceries: '🛒', Shopping: '🛍️', Dining: '🍽️', Travel: '✈️', Healthcare: '🩺', Utilities: '💡', Housing: '🏠', Entertainment: '🎬', Transportation: '🚗', 'Loan interest': '💸', 'Loan charges': '🧾', Other: '📦' };
const icon = (name) => CAT_ICON[name] || '🏷️';
const tint = (hex, a = 0.14) => { const n = parseInt(String(hex || '#7c3aed').slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
function money(amount, cur, opts = {}) {
  const n = Number(amount);
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol', ...opts }).format(n); } catch { return `${n.toFixed(2)} ${cur}`; }
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtDay = (s) => new Date(`${s}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const monthName = (ym) => new Date(`${ym}-15T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const lastDay = (ym) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`; };

// ---------------------------------------------------------------- icons
const P = {
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  report: 'M5 3h10l4 4v14H5zM9 17v-4M12 17v-7M15 17v-2',
  loans: 'M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18',
  jobs: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  bills: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3',
  todo: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
  plus: 'M12 5v14M5 12h14', worth: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  health: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10zM8.5 11h2l1-2 1.5 4 1-2h1.5',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  gear: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19.4 13.5l1.6 1.2-2 3.4-1.9-.7a7 7 0 0 1-1.7 1l-.3 2h-4l-.3-2a7 7 0 0 1-1.7-1l-1.9.7-2-3.4 1.6-1.2a7 7 0 0 1 0-3l-1.6-1.2 2-3.4 1.9.7a7 7 0 0 1 1.7-1l.3-2h4l.3 2a7 7 0 0 1 1.7 1l1.9-.7 2 3.4-1.6 1.2a7 7 0 0 1 0 3z',
  back: 'M15 18l-6-6 6-6', chev: 'M9 6l6 6-6 6', refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
};
const ico = (d, size = 22) => h('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, h('path', { d }));

// ---------------------------------------------------------------- state & shell
const state = { tab: 'home', month: today().slice(0, 7), settings: null, cats: [], me: null, currencies: [] };

// Bottom bar: every module in one strip you swipe left and right; the + (add expense) stays put on the left.
const TABS = [['home', 'Home', 'home'], ['todo', 'To-do', 'todo'], ['bills', 'Bills', 'bills'], ['loans', 'Loans', 'loans'], ['health', 'Health', 'health'],
  ['networth', 'Net worth', 'worth'], ['ledger', 'Ledger', 'lock'], ['report', 'Report', 'report'], ['jobs', 'Jobs', 'jobs'], ['settings', 'Settings', 'gear']];
let tabScroll = 0;
function shell(content) {
  const tab = ([id, label, icon]) => h('button', { class: `tab ${state.tab === id ? 'on' : ''}`, 'data-tab': id, 'aria-label': label, 'aria-current': state.tab === id ? 'page' : null,
    onclick: () => (id === 'settings' ? settingsSheet() : go(id)) }, ico(P[icon]), h('span', { text: label }));
  const strip = h('div', { class: 'tabstrip', role: 'tablist' }, TABS.map(tab));
  strip.addEventListener('scroll', () => { tabScroll = strip.scrollLeft; strip.parentElement?.classList.toggle('more-left', strip.scrollLeft > 4); strip.parentElement?.classList.toggle('more-right', strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 4); }, { passive: true });
  const nav = h('nav', { class: 'tabs' }, h('button', { class: 'fab', 'aria-label': 'Add expense', onclick: () => addExpense() }, '+'), strip);
  clear(app).append(h('div', { class: 'page' }, content), nav);
  // keep where you had scrolled to, and make sure the screen you are on is in view
  strip.scrollLeft = tabScroll;
  requestAnimationFrame(() => {
    const on = strip.querySelector('.tab.on');
    if (on && (on.offsetLeft < strip.scrollLeft || on.offsetLeft + on.offsetWidth > strip.scrollLeft + strip.clientWidth)) strip.scrollLeft = on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2;
    strip.dispatchEvent(new Event('scroll'));
  });
}
function go(tab) { state.tab = tab; render(); window.scrollTo(0, 0); }
function loading() { return h('div', {}, h('div', { class: 'skeleton', style: { height: '200px', marginTop: '20px' } }), h('div', { class: 'skeleton' }), h('div', { class: 'skeleton' })); }

async function render(quiet = false) {
  if (document.querySelector('.scrim')) { if (quiet) return; }
  if (!quiet) shell(loading());
  try {
    if (state.tab === 'home') shell(await homeView());
    else if (state.tab === 'report') shell(await reportView());
    else if (state.tab === 'loans') shell(await loansView());
    else if (state.tab === 'bills') shell(await billsView());
    else if (state.tab === 'todo') shell(await todoView());
    else if (state.tab === 'networth') shell(await networthView());
    else if (state.tab === 'ledger') shell(await ledgerScreen({ h, api, go, ico, P, syncChipEl, addPill, sheet, put, soundAdd, toast, render }));
    else if (state.tab === 'health') shell(await healthPhoneView({ h, api, go, ico, P, syncChipEl, addPill, sheet, put, soundAdd, toast, render }));
    else shell(await jobsView());
  } catch (e) { if (e.message !== 'unpaired') shell(h('div', { class: 'card', style: { marginTop: '40px' } }, h('p', { class: 'err', text: e.message }), h('button', { class: 'btn light', onclick: render }, 'Try again'))); }
}

const newerVersion = (a, b) => { const x = String(a).split('.').map(Number); const y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };

// ---------------------------------------------------------------- sync chip
let chip = null;
function syncChipEl() {
  chip = h('button', { class: 'chip syncchip', 'aria-label': 'Sync status', onclick: () => settingsSheet() });
  drawSyncChip(true);
  return chip;
}
function ago(iso) {
  if (!iso) return 'never';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
}
function drawSyncChip(force = false) {
  if (!chip || (!force && !chip.isConnected)) return;
  const st = local.status();
  const txt = syncState.state === 'running' ? 'Syncing…' : syncState.state === 'offline' ? `Offline${st.pending ? ` · ${st.pending} waiting` : ''}`
    : st.lastError ? 'Sync problem' : st.pending ? `${st.pending} to sync` : `Synced ${ago(st.lastSyncAt)}`;
  chip.replaceChildren(ico(P.refresh, 14), h('span', { text: ` ${txt}` }));
  chip.classList.toggle('bad', !!st.lastError && syncState.state !== 'running');
}

// ---------------------------------------------------------------- Home
async function homeView() {
  const t = today(); const ym = t.slice(0, 7);
  const [tot, list, rem, ov, cash] = await Promise.all([
    api('exp.totals', { from: `${ym}-01`, to: t }), api('exp.list', { limit: 12, sort: 'date', dir: 'desc' }),
    api('loan.reminders').catch(() => []), api('loan.overview').catch(() => null), api('cash.summary').catch(() => ({ wallets: [] }))]);
  const base = tot.baseCurrency;
  const [whole, cents] = money(tot.month.total_fmt, base).split(/(?=[.,]\d{2}$)/);
  const initial = 'M';
  const hero = h('div', { class: 'hero' },
    h('div', { class: 'top' }, h('div', { class: 'avatar', text: initial }), h('span', { class: 'chip', text: monthName(ym) }), syncChipEl()),
    h('div', { class: 'label', text: 'Spent this month' }),
    h('div', { class: 'big' }, whole, cents ? h('span', { class: 'cents', text: cents }) : null),
    h('div', { class: 'sub' }, h('span', { text: `${tot.month.count} expense${tot.month.count === 1 ? '' : 's'}${tot.month.pending ? ` · ${tot.month.pending} awaiting rate` : ''}` })));
  const loanTotal = ov ? ov.baseTotals.totalDue.fmt : '0.00';
  const stats = h('div', { class: 'two' },
    h('div', { class: 'stat' }, h('div', { class: 'ic', style: { background: '#e0f2fe' } }, '📅'), h('div', { class: 'muted small', text: 'This year' }), h('div', { class: 'v', text: money(tot.year.total_fmt, base) })),
    h('div', { class: 'stat', onclick: () => go('loans') }, h('div', { class: 'ic', style: { background: '#ffe4e6' } }, '🏦'), h('div', { class: 'muted small', text: `Loans due${ov?.conversionEstimated ? ' (est.)' : ''}` }), h('div', { class: 'v', text: money(loanTotal, ov?.baseCurrency || base) })));
  const cashCard = !cash.wallets.length ? h('div', { class: 'insight', onclick: () => cashSheet(base) }, h('span', { text: '💵' }), h('div', { class: 'small', text: 'Track cash in hand: tap to enter how much cash you have.' }), h('button', { class: 'pillbtn' }, 'Set')) : h('div', { class: 'card cashm' },
    h('div', { class: 'spread' }, h('div', { class: 'row' }, h('div', { class: 'cat', style: { background: '#dcfce7' } }, '💵'), h('div', {}, h('b', { text: 'Cash in hand' }), h('div', { class: 'muted tiny', text: 'Remaining after cash expenses' }))),
      h('button', { class: 'linkbtn', onclick: () => cashSheet(cash.wallets[0].currency) }, '+ Cash')),
    cash.wallets.map((w) => h('div', { class: 'spread', style: { marginTop: '10px' } }, h('span', { class: 'muted small', text: `${w.currency} · spent ${money(w.spent, w.currency)}` }),
      h('b', { class: w.negative ? 'neg' : 'pos', style: { fontSize: '20px' }, text: money(w.remaining, w.currency) }))));
  const insight = rem.length ? h('div', { class: 'insight' }, h('span', { text: rem[0].severity === 'high' ? '⚠️' : '✨' }), h('div', { class: 'small', text: rem[0].text }), h('button', { class: 'pillbtn', onclick: () => go('loans') }, 'View')) : null;
  const st = local.status();
  const pcV = local._data()?.view?.appVersion;
  const older = pcV && newerVersion(pcV, APP_VERSION) ? h('div', { class: 'alert', onclick: () => location.reload() }, `MAYA on your PC is ${pcV}; this phone app is ${APP_VERSION}. Tap to load the latest phone app.`) : null;
  const problem = st.lastError ? h('div', { class: 'alert', onclick: () => settingsSheet() }, `Sync problem: ${st.lastError} Tap for help.`) : null;
  const firstRun = !st.viewAt ? h('div', { class: 'insight' }, h('span', { text: '💻' }), h('div', { class: 'small', text: 'Loans and job stats appear after MAYA on your PC syncs once. Expenses and cash work already.' })) : null;
  const nw = local._data()?.view?.networth;
  const nwCard = nw ? h('div', { class: 'insight', onclick: () => go('networth') }, h('span', { text: '📈' }), h('div', { class: 'small' }, h('div', { class: 'muted tiny', text: 'Net worth' }), h('b', { style: { fontSize: '18px' }, text: nwMoney(nw.net) })), h('button', { class: 'pillbtn' }, 'View')) : null;
  const hCard = healthCard({ h, go }, local._data()?.view);
  return h('div', {}, hero, older, problem, firstRun, stats, hCard, nwCard, cashCard, insight,
    h('div', { class: 'sec' }, h('b', { text: 'Recent expenses' }), h('button', { class: 'linkbtn', onclick: () => go('report') }, 'See report')),
    h('div', { class: 'card' }, expenseList(list.rows, true)));
}

function expenseList(rows, groupByDay = false) {
  if (!rows.length) return h('div', { class: 'empty', text: 'No expenses yet. Tap + to add one.' });
  const out = []; let day = null;
  for (const e of rows) {
    if (groupByDay && e.date !== day) { day = e.date; out.push(h('div', { class: 'day', text: fmtDay(e.date) })); }
    out.push(h('div', { class: 'item', onclick: () => (e.linked ? toast('Created from a loan payment — edit it in Loans') : addExpense(e)) },
      h('div', { class: 'cat', style: { background: tint(e.category_color) } }, icon(e.category)),
      h('div', { style: { minWidth: 0 } }, h('div', { class: 't', text: e.description || e.category }), h('div', { class: 'muted small', text: e.category })),
      h('div', { class: 'amt' }, h('div', { class: 'neg', text: `-${money(e.amount, e.currency)}` }),
        e.currency !== e.base_currency && e.base_currency ? h('div', { class: 'muted tiny', text: e.base_amount !== null ? `≈ ${money(e.base_amount, e.base_currency)}` : 'rate pending' }) : null,
        e.pending_sync ? h('div', { class: 'muted tiny', text: '⏳ not synced yet' }) : null)));
  }
  return out;
}

// ---------------------------------------------------------------- Report (donut)
async function reportView() {
  const ym = state.month;
  const f = { from: `${ym}-01`, to: lastDay(ym) };
  const [tot, list] = await Promise.all([api('exp.totals', f), api('exp.list', { ...f, limit: 200 })]);
  const base = tot.baseCurrency;
  const total = Number(tot.filtered.total_fmt);
  const cats = tot.byCategory.filter((c) => Number(c.total_fmt) > 0);
  const R = 42; const C = 2 * Math.PI * R; let acc = 0;
  const ring = h('svg', { viewBox: '0 0 100 100' }, h('circle', { cx: 50, cy: 50, r: R, fill: 'none', stroke: '#f0eff5', 'stroke-width': 12 }),
    cats.map((c) => {
      const frac = total ? Number(c.total_fmt) / total : 0; const len = Math.max(0, frac * C - 1.5);
      const el = h('circle', { cx: 50, cy: 50, r: R, fill: 'none', stroke: c.color, 'stroke-width': 12, 'stroke-linecap': 'round', 'stroke-dasharray': `${len} ${C}`, 'stroke-dashoffset': -acc });
      acc += frac * C; return el;
    }));
  return h('div', {},
    h('div', { class: 'bar' }, h('button', { class: 'iconbtn', 'aria-label': 'Previous month', onclick: () => { state.month = shiftMonth(ym, -1); render(); } }, ico(P.back, 18)),
      h('h1', { text: monthName(ym) }),
      h('button', { class: 'iconbtn', 'aria-label': 'Next month', disabled: ym >= today().slice(0, 7), onclick: () => { state.month = shiftMonth(ym, 1); render(); } }, ico(P.chev, 18))),
    h('div', { class: 'card' },
      h('div', { class: 'spread' }, h('b', { text: 'Expenses report' }), h('span', { class: 'badge violet', text: base })),
      h('div', { class: 'donut' }, ring, h('div', { class: 'center' }, h('div', {}, h('span', { class: 'muted small', text: 'Total expenses' }), h('b', { text: money(total, base) })))),
      tot.filtered.pending ? h('div', { class: 'alert', text: `${tot.filtered.pending} foreign-currency expense(s) are waiting for an exchange rate and are not in this total yet.` }) : null),
    h('div', { class: 'sec' }, h('b', { text: 'By category' }), h('span', { class: 'muted small', text: `${tot.filtered.count} expenses` })),
    cats.length ? cats.map((c) => {
      const pct = total ? Math.round((Number(c.total_fmt) / total) * 100) : 0;
      return h('div', { class: 'card' }, h('div', { class: 'row' }, h('div', { class: 'cat', style: { background: tint(c.color) } }, icon(c.name)),
        h('div', { style: { flex: 1 } }, h('div', { class: 'spread' }, h('b', { text: c.name }), h('b', { text: money(c.total_fmt, base) })),
          h('div', { class: 'muted small', text: `${pct}% of total · ${c.n} item${c.n === 1 ? '' : 's'}` }),
          h('div', { class: 'prog' }, h('i', { style: { width: `${pct}%`, background: c.color } })))));
    }) : h('div', { class: 'card' }, h('div', { class: 'empty', text: 'Nothing spent this month.' })),
    list.rows.length ? [h('div', { class: 'sec' }, h('b', { text: 'All expenses' })), h('div', { class: 'card' }, expenseList(list.rows, true))] : null);
}

// ---------------------------------------------------------------- Loans
async function loansView() {
  if (!local.status().viewAt) return waitingForPc('Loans & Liabilities');
  const [ov, rem] = await Promise.all([api('loan.overview'), api('loan.reminders')]);
  const active = ov.loans.filter((l) => l.status === 'active');
  const ringSvg = (pct, color) => {
    const R = 19; const C = 2 * Math.PI * R;
    return h('svg', { class: 'ring', viewBox: '0 0 46 46' }, h('circle', { cx: 23, cy: 23, r: R, fill: 'none', stroke: '#f0eff5', 'stroke-width': 5 }),
      h('circle', { cx: 23, cy: 23, r: R, fill: 'none', stroke: color, 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-dasharray': `${(pct / 100) * C} ${C}`, transform: 'rotate(-90 23 23)' }),
      h('text', {}, ''));
  };
  const palette = ['#f97316', '#7c3aed', '#06b6d4', '#ec4899', '#22c55e', '#3b82f6'];
  return h('div', {},
    h('div', { class: 'bar' }, h('h1', { text: 'Loans & Liabilities' }), h('span', { class: 'badge violet', text: `${ov.counts.active} active` })),
    h('div', { class: 'muted tiny', style: { margin: '-6px 4px 10px' }, text: `Figures from your PC, updated ${ago(local.status().viewAt)}` }),
    h('div', { class: 'card' },
      h('div', { class: 'muted small', text: `Total outstanding${ov.conversionEstimated ? ` (estimated in ${ov.baseCurrency})` : ''}` }),
      h('div', { style: { fontSize: '30px', fontWeight: 750, letterSpacing: '-.02em' }, text: money(ov.baseTotals.totalDue.fmt, ov.baseCurrency) }),
      h('div', { class: 'row small', style: { marginTop: '6px', flexWrap: 'wrap' } },
        h('span', { class: 'badge green', text: `Repaid ${money(ov.baseTotals.totalRepaid.fmt, ov.baseCurrency)}` }),
        h('span', { class: 'badge amber', text: `Interest paid ${money(ov.baseTotals.interestPaid.fmt, ov.baseCurrency)}` }),
        ov.counts.overdue ? h('span', { class: 'badge red', text: `${ov.counts.overdue} overdue` }) : null)),
    rem.length ? [h('div', { class: 'sec' }, h('b', { text: 'Reminders' })), h('div', { class: 'card' }, rem.slice(0, 6).map((r) => h('div', { class: 'item' },
      h('div', { class: 'cat', style: { background: r.severity === 'high' ? '#ffe4e6' : '#f1ebff' } }, r.severity === 'high' ? '⚠️' : '🔔'), h('div', { class: 'small', text: r.text }))))] : null,
    local._data()?.view?.ledger ? h('div', { class: 'insight', onclick: () => go('ledger') }, h('span', { text: '🔒' }), h('div', { class: 'small' }, h('div', { class: 'muted tiny', text: 'Private ledger' }),
      h('b', { text: `${cad(local._data().view.ledger.owing)} owing` })), h('button', { class: 'pillbtn' }, 'Open')) : null,
    h('div', { class: 'sec' }, h('b', { text: 'Your loans' })),
    active.length ? active.map((l, i) => {
      const paid = l.principalPaid; const pct = Math.min(100, Math.round((paid / Math.max(1, paid + l.principal)) * 100));
      const color = palette[i % palette.length];
      return h('div', { class: 'card', onclick: () => loanSheet(l.id) },
        h('div', { class: 'row' }, h('div', { class: 'cat', style: { background: tint(color) } }, l.loan_type === 'gold' ? '🪙' : l.loan_type === 'home' ? '🏠' : l.loan_type === 'vehicle' ? '🚗' : l.loan_type === 'education' ? '🎓' : l.loan_type === 'family' ? '🤝' : '🏦'),
          h('div', { style: { flex: 1, minWidth: 0 } }, h('b', { text: l.name }), h('div', { class: 'muted small', text: `${l.borrower}${l.institution ? ` · ${l.institution}` : ''} · ${l.current_rate}%` })),
          ringSvg(pct, color)),
        h('div', { class: 'spread', style: { marginTop: '10px' } }, h('div', {}, h('div', { class: 'muted tiny', text: 'Outstanding' }), h('b', { text: money(l.totalDue / 10 ** (l.currency === 'JPY' || l.currency === 'KRW' ? 0 : 2), l.currency) })),
          h('div', { style: { textAlign: 'right' } }, h('div', { class: 'muted tiny', text: l.next_due ? 'Next due' : 'Maturity' }), h('b', { text: l.next_due || l.maturity_date || '—' }))),
        h('div', { class: 'prog' }, h('i', { style: { width: `${pct}%`, background: color } })),
        h('div', { class: 'muted tiny', style: { marginTop: '4px' }, text: `${pct}% of principal repaid` }),
        l.overdue ? h('div', { class: 'alert', text: l.overdue_reason }) : null);
    }) : h('div', { class: 'card' }, h('div', { class: 'empty', text: 'No active loans. Add loans in MAYA on your PC.' })));
}

async function loanSheet(id) {
  const d = await api('loan.get', { id });
  const s = d.summary; const cur = s.currency; const dec = cur === 'JPY' || cur === 'KRW' ? 0 : 2;
  const m = (minor) => money(minor / 10 ** dec, cur);
  const { body, close } = sheet(d.loan.name);
  const row = (k, v) => h('div', { class: 'spread', style: { padding: '7px 0', borderTop: '1px solid var(--line)' } }, h('span', { class: 'muted', text: k }), h('b', { text: v }));
  const err = h('p', { class: 'err' });
  const amt = h('input', { type: 'text', inputmode: 'decimal', placeholder: '0.00', 'aria-label': 'Payment amount' });
  const date = h('input', { type: 'date', value: today(), max: today() });
  const ref = h('input', { type: 'text', placeholder: 'Reference (optional)', maxLength: 80 });
  put(body, 
    h('div', { class: 'muted small', style: { marginBottom: '8px' }, text: `${s.type_label} · ${s.borrower}${s.institution ? ` · ${s.institution}` : ''}${s.account_masked ? ` · ${s.account_masked}` : ''}` }),
    row('Outstanding principal', m(s.principal)), row('Outstanding interest (est.)', m(s.interest)), s.charges ? row('Charges due', m(s.charges)) : null,
    row('Total due', m(s.totalDue)), row('Principal repaid', m(s.principalPaid)), row('Interest paid', m(s.interestPaid)), row('Current rate', `${s.current_rate}%`),
    d.projection?.available ? row('Projected future interest', m(d.projection.futureInterest)) : null,
    h('div', { class: 'muted tiny', style: { margin: '6px 0 16px' }, text: s.interest_status }),
    d.pending?.length ? h('div', { class: 'alert', text: `Waiting for your PC: ${d.pending.map((p) => `${money(p.total, p.currency)} on ${p.date}`).join(', ')}. The balance above updates after MAYA on your PC processes it.` }) : null,
    d.loan.status === 'active' && state.me?.role === 'owner' ? [
      h('h2', { text: 'Record a payment', style: { fontSize: '16px' } }),
      h('div', { class: 'amountin' }, amt, h('b', { text: cur })),
      h('label', { class: 'field' }, 'Payment date', date), h('label', { class: 'field' }, 'Reference', ref),
      h('p', { class: 'muted tiny', text: 'Saved on this phone now. MAYA on your PC splits it into charges, interest and principal the next time it syncs. For a custom split, use the PC.' }), err,
      h('button', { class: 'btn primary', onclick: async (e) => {
        e.target.disabled = true; err.textContent = '';
        try { await api('loan.addTxn', { id, type: 'payment', date: date.value, total: amt.value.trim(), reference: ref.value.trim() || undefined }); close(); toast('Payment saved — your PC will apply it'); render(); } catch (x) { err.textContent = x.message; e.target.disabled = false; }
      } }, 'Save payment')] : null);
}

// ---------------------------------------------------------------- Jobs
async function jobsView() {
  if (!local.status().viewAt) return waitingForPc('Job Publisher');
  let d;
  try { d = await api('jp.dashboard'); } catch { return waitingForPc('Job Publisher'); }
  const tile = (n, l, bg, emoji, view) => h('button', { class: 'stat tap', onclick: () => jobListSheet(view) }, h('div', { class: 'ic', style: { background: bg } }, emoji), h('div', { class: 'v', text: String(n) }), h('div', { class: 'muted small', text: `${l} ›` }));
  return h('div', {},
    h('div', { class: 'bar' }, h('h1', { text: 'Job Publisher' }), h('span', { class: `badge ${d.linkedin.status === 'connected' ? 'green' : 'amber'}`, text: d.linkedin.status === 'connected' ? 'LinkedIn connected' : 'LinkedIn not connected' })),
    h('div', { class: 'two' }, tile(d.stats.newLeads, 'New job leads', '#e0f2fe', '🔎', 'leads'), tile(d.stats.verified, 'Verified', '#dcfce7', '✅', 'verifiedJobs')),
    h('div', { class: 'two' }, tile(d.stats.scheduled, 'Scheduled', '#f1ebff', '🗓️', 'scheduled'), tile(d.stats.publishedToday, 'Published today', '#ffedd5', '🚀', 'publishedToday')),
    h('div', { class: 'insight', onclick: () => jobListSheet(d.stats.needsReview ? 'needsReview' : 'drafts') }, h('span', { text: '📝' }),
      h('div', { class: 'small', text: d.stats.needsReview ? `${d.stats.needsReview} post(s) need your review` : 'Post drafts' }), h('button', { class: 'pillbtn' }, 'Open')),
    h('div', { class: 'sec' }, h('b', { text: 'Upcoming posts' })),
    h('div', { class: 'card' }, d.upcoming.length ? d.upcoming.map((q) => h('div', { class: 'item' }, h('div', { class: 'cat', style: { background: '#f1ebff' } }, '💼'),
      h('div', {}, h('div', { class: 't', text: q.job_title || 'No eligible job yet' }), h('div', { class: 'muted small', text: new Date(q.scheduled_at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) })))) : h('div', { class: 'empty', text: 'Nothing scheduled.' })),
    h('p', { class: 'muted tiny', style: { textAlign: 'center' }, text: `Scanning and posting run on your PC. Summary updated ${ago(local.status().viewAt)}.` }));
}

const JOB_STATUS_COLOR = { ok: '#16a34a', bad: '#dc2626', warn: '#d97706' };
async function jobListSheet(viewName) {
  let l;
  try { l = await api('jp.list', { view: viewName }); } catch (e) { toast(e.message); return; }
  const { body } = sheet(l.title);
  const open = new Set();
  const listEl = h('div');
  const draw = () => {
    listEl.replaceChildren(...(l.items.length ? l.items.map((it) => {
      const isOpen = open.has(it.key);
      const sub = [it.employer, it.location].filter(Boolean).join(' · ');
      const head = h('button', { class: 'jl-head', 'aria-expanded': String(isOpen), onclick: () => { if (isOpen) open.delete(it.key); else open.add(it.key); draw(); } },
        h('span', { class: 'chev', text: isOpen ? '▾' : '▸' }),
        h('span', { class: 'jl-t' }, h('b', { text: it.title }), sub ? h('span', { class: 'muted tiny', text: sub }) : null),
        h('span', { class: 'badge', text: it.postStatusLabel && it.type !== 'post' ? `Post: ${it.postStatusLabel}` : it.statusLabel }));
      const box = h('div', { class: `jl ${isOpen ? 'open' : ''}` }, head);
      if (isOpen) {
        const kv = [['Category', it.category], ['Work', it.arrangement], ['Type', it.employmentType], ['Salary', it.salary], ['Scheduled', it.scheduledAt ? new Date(it.scheduledAt).toLocaleString() : null], ['Found in', it.type !== 'post' ? it.source : null]].filter(([, v]) => v);
        box.append(...[
          kv.length ? h('div', { class: 'kvs' }, kv.map(([k, v]) => h('div', {}, h('span', { class: 'muted tiny', text: k }), h('div', { class: 'small', text: String(v).replace(/_/g, ' ') })))) : null,
          it.reason || it.vacancyReason ? h('div', { class: 'alert small', text: it.reason || it.vacancyReason }) : null,
          it.postText ? h('div', {}, h('div', { class: 'muted tiny', text: 'Post preview' }), h('div', { class: 'posttext', text: it.postText })) : null,
          !it.postText && (it.description || it.snippet) ? h('div', { class: 'posttext small', text: it.description || it.snippet }) : null,
          h('div', { class: 'row wrap' },
            it.postText ? h('button', { class: 'btn primary sm', onclick: async () => {
              try { await navigator.clipboard.writeText(it.postText); } catch { /* ignore */ }
              if (confirm('Post copied. Open LinkedIn to paste it on your company page?')) window.open('https://www.linkedin.com/feed/', '_blank', 'noopener');
            } }, 'Copy post & open LinkedIn') : null,
            it.applicationUrl ? h('button', { class: 'btn light sm', onclick: () => window.open(it.applicationUrl, '_blank', 'noopener') }, 'Job page ↗') : null),
          it.postText ? h('p', { class: 'muted tiny', text: 'Publishing through the LinkedIn connection, editing and scheduling stay on your PC.' }) : null].filter(Boolean));
      }
      return box;
    }) : [h('div', { class: 'empty', text: 'Nothing here right now.' })]));
  };
  put(body, h('p', { class: 'muted small', text: `${l.description}${l.total > l.items.length ? ` Showing the newest ${l.items.length} of ${l.total}.` : ''}` }), listEl);
  draw();
}

// ---------------------------------------------------------------- Bills (Home Expenses)
const BILL_ICON = { Internet: '🌐', 'Mobile phone': '📱', 'Electricity (Hydro)': '💡', Water: '🚰', 'Heating / Gas': '🔥', 'Property tax': '🏛️', 'Home insurance': '🛡️', 'Rent paid': '🔑', 'Maintenance & repairs': '🔧', 'Condo / HOA fees': '🏢' };
async function billsView() {
  if (!local.status().viewAt) return waitingForPc('Home Expenses');
  let v;
  try { v = await api('home.view'); } catch (e) { return h('div', {}, h('div', { class: 'bar' }, h('h1', { text: 'Home Expenses' })), h('div', { class: 'card' }, h('div', { class: 'empty', text: e.message }))); }
  const b = v.month.baseCurrency;
  const m = v.month;
  const pendingPaid = new Set(v.pending.filter((p) => p.kind === 'paid').map((p) => p.billId));
  const hero = h('div', { class: 'hero bills' },
    h('div', { class: 'top' }, h('div', { class: 'avatar', text: '🏠' }), h('span', { class: 'chip', text: monthName(today().slice(0, 7)) }), syncChipEl()),
    h('div', { class: 'label', text: 'Household bills this month' }),
    h('div', { class: 'big', text: money(m.spent, b) }),
    h('div', { class: 'sub' }, h('span', { text: `Tenants −${money(m.tenantShare, b)} · Rent −${money(m.rentIncome, b)} · ${m.netIsIncome ? 'net income' : 'your cost'} ${money(m.netCost, b)}` })));
  const unpaid = v.bills.filter((x) => x.status === 'unpaid');
  // Rent owed is summarised per tenant in the Tenants card, so it isn't repeated month by month here.
  const reminders = v.reminders.filter((r) => r.kind !== 'rent').slice(0, 6).map((r) => h('div', { class: 'item' }, h('div', { class: 'cat', style: { background: r.severity === 'bad' ? '#fee2e2' : '#fef3c7' } }, r.kind === 'rent' ? '🔑' : r.kind === 'expected' ? '🗓️' : '⏰'),
    h('div', { style: { minWidth: 0 } }, h('div', { class: 'small', text: r.text })),
    r.kind === 'rent' ? h('button', { class: 'pillbtn', onclick: () => rentSheet(v, r.tenantId) }, 'Rent') : r.billId && r.kind !== 'expected' ? h('button', { class: 'pillbtn', onclick: () => paidSheet(r.billId) }, 'Paid') : null));
  const tenants = v.balances.map((t) => h('div', { class: 'item' }, h('div', { class: 'cat', style: { background: '#e0e7ff' } }, '👤'),
    h('div', { style: { minWidth: 0 } }, h('div', { class: 't', text: `${t.name}${t.unit ? ` · ${t.unit}` : ''}` }),
      h('div', { class: 'muted tiny', text: [Number(t.rent_owed) ? `Rent owed ${money(t.rent_owed, t.currency)} (${t.rent_months.length} month${t.rent_months.length === 1 ? '' : 's'})` : null, t.utilities_owed.length ? `Utilities owed ${t.utilities_owed.map((u) => money(u.amount, u.currency)).join(' + ')}` : null].filter(Boolean).join(' · ') || 'All settled' })),
    h('button', { class: 'pillbtn', onclick: () => rentSheet(v, t.id) }, 'Rent')));
  const billRow = (x) => h('div', { class: 'item', onclick: () => billSheet(x, pendingPaid.has(x.id)) },
    h('div', { class: 'cat', style: { background: tint(x.type_color) } }, BILL_ICON[x.type] || '🏠'),
    h('div', { style: { minWidth: 0 } }, h('div', { class: 't', text: x.provider || x.type }), h('div', { class: 'muted tiny', text: `${x.type} · ${fmtDay(x.bill_date)}${x.shared ? ` · split ${x.charges.length}` : ''}` })),
    h('div', { class: 'amt' }, h('div', { class: 'neg', text: `-${money(x.amount, x.currency)}` }),
      h('div', { class: 'muted tiny', text: pendingPaid.has(x.id) ? '⏳ paid (syncing)' : x.status === 'paid' ? 'Paid' : x.overdue ? 'Overdue' : x.due_date ? `Due ${fmtDay(x.due_date)}` : 'Unpaid' })));
  return h('div', {}, hero,
    v.pending.length ? h('div', { class: 'card' }, h('b', { class: 'small', text: 'Waiting for your PC' }), v.pending.map((p) => h('div', { class: 'muted small', text: `⏳ ${p.text}` }))) : null,
    h('button', { class: 'btn primary', style: { margin: '6px 0 4px' }, onclick: () => billAddSheet(v) }, '+ Add a bill'),
    reminders.length ? [h('div', { class: 'sec' }, h('b', { text: 'Needs attention' })), h('div', { class: 'card' }, reminders)] : null,
    tenants.length ? [h('div', { class: 'sec' }, h('b', { text: 'Tenants' })), h('div', { class: 'card' }, tenants)] : null,
    unpaid.length ? [h('div', { class: 'sec' }, h('b', { text: `Unpaid (${unpaid.length})` })), h('div', { class: 'card' }, unpaid.map(billRow))] : null,
    h('div', { class: 'sec' }, h('b', { text: 'Recent bills' })),
    h('div', { class: 'card' }, v.bills.length ? v.bills.filter((x) => x.status === 'paid').slice(0, 25).map(billRow) : h('div', { class: 'empty', text: 'No bills yet.' })),
    h('p', { class: 'muted tiny', style: { textAlign: 'center' }, text: `From your PC, updated ${ago(local.status().viewAt)}. Changes here are applied by MAYA on your PC at its next sync.` }));
}

function billSheet(x, pendingPaid) {
  const { body, close } = sheet(x.provider || x.type);
  const row = (k, val) => (val ? h('div', { class: 'spread', style: { padding: '6px 0', borderTop: '1px solid var(--line)' } }, h('span', { class: 'muted', text: k }), h('b', { text: val })) : null);
  put(body, row('Type', x.type), row('Amount', `${money(x.amount, x.currency)} ${x.currency}`), row('Bill date', x.bill_date), row('Due', x.due_date), row('Period', x.period_from ? `${x.period_from} → ${x.period_to || ''}` : null),
    row('Status', pendingPaid ? 'Paid (syncing)' : x.status === 'paid' ? `Paid ${x.paid_date || ''}${x.payment_label ? ` · ${x.payment_label}` : ''}` : x.overdue ? 'Overdue' : 'Unpaid'),
    x.shared ? row('Your share', money(x.your_share, x.currency)) : null,
    x.shared ? h('div', { class: 'card', style: { marginTop: '10px' } }, x.charges.map((c) => h('div', { class: 'spread', style: { padding: '6px 0' } },
      h('div', {}, h('b', { class: 'small', text: c.tenant }), h('div', { class: 'muted tiny', text: `${c.share_pct}% = ${money(c.amount, x.currency)} · ${c.status}` })),
      c.status === 'owed' ? h('button', { class: 'pillbtn', onclick: async () => { await api('home.shareSet', { id: c.id, status: 'received' }); close(); toast('Saved — your PC will apply it'); render(); } }, 'Received') : null))) : null,
    x.status !== 'paid' && !pendingPaid ? h('button', { class: 'btn primary', style: { marginTop: '12px' }, onclick: () => { close(); paidSheet(x.id); } }, 'Mark paid') : null);
}

function paidSheet(id) {
  const { body, close } = sheet('Mark bill paid');
  let method = 'card';
  const chips = h('div', { class: 'chips' });
  const draw = () => chips.replaceChildren(...[['card', '💳', 'Card'], ['bank', '🏦', 'Bank'], ['autopay', '🔁', 'Auto-pay'], ['cash', '💵', 'Cash']].map(([v2, ic, l]) => h('button', { class: v2 === method ? 'on' : '', type: 'button', onclick: () => { method = v2; draw(); } }, ic, l)));
  draw();
  const d = h('input', { type: 'date', value: today(), max: today() });
  put(body, chips, h('label', { class: 'field' }, 'Paid on', d),
    h('button', { class: 'btn primary', onclick: async () => { await api('home.billPaid', { id, paidDate: d.value, paymentMethod: method }); close(); toast('Saved — your PC will apply it'); render(); } }, 'Mark paid'));
}

function rentSheet(v, tenantId) {
  const t = v.tenants.find((x) => x.id === tenantId) || v.tenants[0];
  if (!t) { toast('Add tenants in MAYA on your PC first'); return; }
  const bal = v.balances.find((x) => x.id === t.id);
  const owed = bal?.rent_months?.[0];
  const { body, close } = sheet(`Rent from ${t.name}`);
  const amt = h('input', { type: 'text', inputmode: 'decimal', value: owed ? owed.owed : (Number(t.rent) ? t.rent : ''), 'aria-label': 'Amount' });
  const month = h('input', { type: 'month', value: owed ? owed.period : today().slice(0, 7) });
  const err = h('p', { class: 'err' });
  put(body, bal?.rent_months?.length ? h('p', { class: 'muted small', text: `Owed: ${bal.rent_months.map((x) => `${x.period} ${money(x.owed, t.currency)}`).join(', ')}` }) : null,
    h('div', { class: 'amountin' }, amt, h('b', { text: t.currency })), h('label', { class: 'field' }, 'For month', month), err,
    h('button', { class: 'btn primary', onclick: async () => {
      err.textContent = '';
      try { await api('home.rentAdd', { tenantId: t.id, amount: amt.value.trim(), period: month.value, paymentMethod: 'e-transfer' }); close(); toast('Saved — your PC will apply it'); render(); } catch (e) { err.textContent = e.message; }
    } }, 'Record rent'));
}

function billAddSheet(v) {
  const { body, close } = sheet('Add a bill');
  let typeId = (v.types.find((t) => t.is_utility) || v.types[0]).id; let paid = false; let shared = false;
  const types = h('div', { class: 'chips wrap' });
  const drawTypes = () => types.replaceChildren(...v.types.map((t) => h('button', { class: t.id === typeId ? 'on' : '', type: 'button', onclick: () => { typeId = t.id; shared = !!t.is_utility && v.tenants.some((x) => x.active) && shared; drawTypes(); } }, BILL_ICON[t.name] || '🏠', t.name)));
  drawTypes();
  const amt = h('input', { type: 'text', inputmode: 'decimal', placeholder: '0.00', 'aria-label': 'Amount' });
  const provider = h('input', { type: 'text', placeholder: 'Provider, e.g. Rogers' });
  const billDate = h('input', { type: 'date', value: today(), max: today() });
  const due = h('input', { type: 'date' });
  const toggles = h('div', { class: 'chips' });
  const drawToggles = () => toggles.replaceChildren(
    h('button', { class: paid ? 'on' : '', type: 'button', onclick: () => { paid = !paid; drawToggles(); } }, paid ? '✅' : '⬜', 'Already paid'),
    v.tenants.some((x) => x.active) ? h('button', { class: shared ? 'on' : '', type: 'button', onclick: () => { shared = !shared; drawToggles(); } }, shared ? '✅' : '⬜', 'Split with tenants') : null);
  drawToggles();
  const err = h('p', { class: 'err' });
  put(body, types, h('div', { class: 'amountin' }, amt, h('b', { text: v.month.baseCurrency })), h('label', { class: 'field' }, 'Provider', provider),
    h('div', { class: 'two' }, h('label', { class: 'field' }, 'Bill date', billDate), h('label', { class: 'field' }, 'Due date', due)), toggles, err,
    h('button', { class: 'btn primary', onclick: async () => {
      err.textContent = '';
      try {
        await api('home.billAdd', { typeId, amount: amt.value.trim(), currency: v.month.baseCurrency, provider: provider.value.trim(), billDate: billDate.value, dueDate: due.value || undefined, paid, shared, repeat: 'monthly' });
        close(); toast('Saved — your PC will add it at its next sync'); render();
      } catch (e) { err.textContent = e.message; }
    } }, 'Save bill'),
    h('p', { class: 'muted tiny', text: shared ? 'Your PC splits it using each tenant’s usual share.' : 'Set as a monthly bill. Change details on your PC.' }));
  setTimeout(() => amt.focus(), 250);
}

function waitingForPc(title) {
  return h('div', {}, h('div', { class: 'bar' }, h('h1', { text: title })),
    h('div', { class: 'card' }, h('div', { class: 'empty', text: 'This appears after MAYA on your PC syncs once. Make sure phone sync is on in MAYA (Home → iPhone app) and the PC is online.' }),
      h('button', { class: 'btn light', onclick: () => syncNow(true) }, 'Sync now')));
}

// ---------------------------------------------------------------- Add / edit expense
// ---------------------------------------------------------------- To-do
const TD_PC = { 1: '#ef4444', 2: '#f59e0b', 3: '#3b82f6', 4: '#94a3b8' };
async function todoView() {
  let v;
  try { v = await api('todo.view'); } catch (e) { return h('div', {}, h('div', { class: 'bar' }, h('h1', { text: 'To-do' })), h('div', { class: 'card' }, h('div', { class: 'empty', text: e.message }))); }
  const t0 = v.today;
  const addDays = (d, n) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  const label = (d) => (d === t0 ? 'Today' : d === addDays(t0, 1) ? 'Tomorrow' : new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }));
  const t12 = (t) => { if (!t) return ''; const [a, b] = t.split(':').map(Number); return `${((a + 11) % 12) + 1}${b ? `:${String(b).padStart(2, '0')}` : ''} ${a < 12 ? 'am' : 'pm'}`; };
  const byDue = (a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (a.time || '99').localeCompare(b.time || '99') || a.priority - b.priority;
  const tasks = v.tasks.slice().sort(byDue);
  const overdue = tasks.filter((t) => t.due && t.due < t0); const today = tasks.filter((t) => t.due === t0);
  const soon = tasks.filter((t) => t.due && t.due > t0 && t.due <= addDays(t0, 7)); const later = tasks.filter((t) => !t.due || t.due > addDays(t0, 7));
  const doneN = v.done.length; const total = doneN + overdue.length + today.length;
  const item = (t) => h('div', { class: 'item td-item', style: { borderLeft: `4px solid ${t.project?.color || '#cbd5e1'}` } },
    h('button', { class: 'td-chk', 'aria-label': `Complete: ${t.title}`, style: { borderColor: TD_PC[t.priority] || '#94a3b8' }, onclick: async () => { await api('todo.done', { uid: t.uid, title: t.title }); soundDone(); toast(t.repeat ? 'Done · your PC moves it to the next date' : 'Done'); render(true); } }),
    h('button', { class: 'td-body', onclick: () => todoSheet(t, label, t12) },
      h('div', { class: 't', text: t.title }),
      h('div', { class: 'muted', text: [t.due ? `${label(t.due)}${t.time ? ` · ${t12(t.time)}` : ''}` : '', t.repeatLabel ? `↻ ${t.repeatLabel}` : '', t.subtasks?.total ? `☐ ${t.subtasks.done}/${t.subtasks.total}` : '', t.project?.name, t.waiting ? 'waiting to sync' : ''].filter(Boolean).join(' · ') })));
  const section = (title, list, color) => (list.length ? h('div', { class: 'card td-card' }, h('div', { class: 'td-h', style: { color } }, `${title} · ${list.length}`), list.map(item)) : null);
  const sound = h('button', { class: 'chip', 'aria-pressed': String(soundsOn()), onclick: () => { setSounds(!soundsOn()); if (soundsOn()) soundDone(); render(true); } }, soundsOn() ? 'Sounds on' : 'Sounds off');
  return h('div', {},
    h('div', { class: 'bar' }, h('h1', { text: 'To-do' }), syncChipEl()),
    h('div', { class: 'card td-progress' }, h('div', { class: 'row' }, h('b', { text: 'Today' }), h('span', { class: 'muted', style: { marginLeft: 'auto' }, text: `${doneN} of ${total} done` })),
      h('div', { class: 'td-bar' }, h('div', { style: { width: `${total ? Math.round((doneN / total) * 100) : 0}%` } }))),
    v.adding.length ? h('div', { class: 'card td-card' }, h('div', { class: 'td-h', text: 'Waiting for your PC' }), v.adding.map((a) => h('div', { class: 'item' }, h('div', { class: 't', text: a.title })))) : null,
    section('Overdue', overdue, '#dc2626'), section('Today', today, '#2563eb'), section('Next 7 days', soon, '#7c3aed'), section('Later and no date', later, '#64748b'),
    !overdue.length && !today.length ? h('div', { class: 'card' }, h('div', { class: 'empty', text: 'Nothing left for today.' })) : null,
    v.done.length ? h('div', { class: 'card td-card' }, h('div', { class: 'td-h', text: `Done today · ${v.done.length}` }), v.done.map((t) => h('div', { class: 'item td-done' }, h('div', { class: 't', text: t.title })))) : null,
    h('div', { class: 'row', style: { justifyContent: 'center', marginTop: '6px' } }, sound),
    addPill(todoAddSheet));
}
/** The + Add button at the lower right, above the tab bar. */
const addPill = (onclick, label = 'Add') => h('button', { class: 'addpill', onclick }, ico(P.plus, 20), label.replace(/^\+\s*/, ''));
function todoAddSheet() {
  const { body, close } = sheet('Add');
  const input = h('input', { type: 'text', 'aria-label': 'Task', enterkeyhint: 'done', class: 'addin' });
  const add = async () => { if (!input.value.trim()) { input.focus(); return; } await api('todo.add', { text: input.value }); soundAdd(); close(); toast('Added'); render(true); };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
  put(body, input, h('button', { class: 'btn primary', style: { width: '100%', marginTop: '12px' }, onclick: add }, 'Add'));
  setTimeout(() => input.focus(), 60);
}

// ---------------------------------------------------------------- Net worth
const NW_KINDS = [['property', 'Property & land'], ['house', 'House'], ['vehicle', 'Vehicles'], ['gold', 'Gold'], ['silver', 'Silver'], ['fd', 'Fixed deposits'], ['invest', 'Investments'], ['trade', 'Trading'], ['cash', 'Cash & bank'], ['other', 'Other']];
const nwMoney = (x, short = false) => {
  if (!x) return '—';
  const n = Number(x.fmt);
  if (short && x.currency === 'INR' && Math.abs(n) >= 1e5) return Math.abs(n) >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : `₹${(n / 1e5).toFixed(1)} L`;
  if (short && Math.abs(n) >= 1e4) { try { return new Intl.NumberFormat('en-CA', { style: 'currency', currency: x.currency, notation: 'compact', maximumFractionDigits: 1 }).format(n); } catch { /* fall through */ } }
  try { return new Intl.NumberFormat(x.currency === 'INR' ? 'en-IN' : undefined, { style: 'currency', currency: x.currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(n); } catch { return `${n} ${x.currency}`; }
};
async function networthView() {
  let v;
  const bar = h('div', { class: 'bar' }, h('button', { class: 'chip', 'aria-label': 'Back', onclick: () => go('home') }, ico(P.back, 16)), h('h1', { text: 'Net worth' }), syncChipEl());
  try { v = await api('networth.view'); } catch (e) { return h('div', {}, bar, h('div', { class: 'card' }, h('div', { class: 'empty', text: e.message }))); }
  const kinds = v.kinds.slice().sort((a, b) => b.share - a.share);
  return h('div', {}, bar,
    h('div', { class: 'card nwhero' }, h('div', { class: 'muted small', text: 'Total of everything you own' }), h('div', { class: 'nwbig', text: nwMoney(v.total) }),
      v.change ? h('div', { class: 'small', style: { color: v.change.assets.minor >= 0 ? '#16a34a' : '#dc2626' }, text: `${v.change.assets.minor >= 0 ? '▲' : '▼'} ${nwMoney({ ...v.change.assets, fmt: String(Math.abs(Number(v.change.assets.fmt))) }, true)} since last month` }) : null,
      h('div', { class: 'spread nwnet' }, h('span', { class: 'muted', text: 'Net worth after loans' }), h('b', { text: nwMoney(v.net) }))),
    (v.multi || []).some((x) => !x.unavailable) ? h('div', { class: 'nw3' }, v.multi.filter((x) => !x.unavailable).map((x) => h('div', { class: `nw3c nw3-${x.currency}` },
      h('div', { class: 'tiny muted', text: x.currency }), h('b', { text: nwMoney(x.total, true) }), h('div', { class: 'tiny muted', text: `net ${nwMoney(x.net, true)}` })))) : null,
    kinds.length ? h('div', { class: 'nwbar' }, kinds.map((k) => h('div', { style: { width: `${k.share}%`, background: k.color } }))) : null,
    v.adding.length ? h('div', { class: 'card td-card' }, h('div', { class: 'td-h', text: 'Waiting for your PC' }), v.adding.map((a) => h('div', { class: 'item' }, h('div', { class: 't', text: a.name })))) : null,
    v.needsRate.length ? h('div', { class: 'alert', text: `Enter today’s ${v.needsRate.join(' and ')} price per gram in MAYA on your PC to value it.` }) : null,
    h('div', { class: 'card' }, kinds.length ? kinds.map((k) => h('details', { class: 'nwcat' },
      h('summary', {}, h('span', { class: 'nwsw', style: { background: k.color } }), h('span', { class: 'nwl' }, k.label, h('span', { class: 'muted tiny', text: ` · ${k.count}` })), h('span', { class: 'nwr' }, nwMoney(k.total, true), h('span', { class: 'muted tiny', text: ` ${Math.round(k.share)}%` }))),
      v.items.filter((x) => x.kind === k.kind).map((x) => h('div', { class: 'item' }, h('div', { style: { minWidth: 0, flex: 1 } }, h('div', { class: 't', text: x.name }), h('div', { class: 'muted tiny', text: x.detail })), h('b', { text: nwMoney(x.inBase) }))))) : h('div', { class: 'empty', text: 'Nothing yet. Tap + Add, or add things in MAYA on your PC.' })),
    h('p', { class: 'muted tiny', style: { textAlign: 'center' }, text: 'Edit values and gold/silver prices on your PC.' }),
    addPill(networthAddSheet));
}
function networthAddSheet() {
  const { body, close } = sheet('Add');
  let kind = 'gold'; let purity = 22;
  const chips = h('div', { class: 'chips' }); const form = h('div'); const err = h('p', { class: 'err' });
  const f = {};
  const inp = (k, label, type = 'text', mode) => { f[k] = h('input', { type, inputmode: mode, 'aria-label': label, placeholder: label }); return h('label', { class: 'lbl' }, h('span', { class: 'muted small', text: label }), f[k]); };
  const draw = () => {
    chips.replaceChildren(...NW_KINDS.map(([k, l]) => h('button', { class: `chipbtn ${k === kind ? 'on' : ''}`, onclick: () => { kind = k; purity = k === 'gold' ? 22 : 999; draw(); } }, l)));
    for (const k of Object.keys(f)) delete f[k];
    const parts = [inp('name', 'Name')];
    if (kind === 'gold' || kind === 'silver') {
      parts.push(inp('grams', 'Weight in grams', 'text', 'decimal'));
      parts.push(h('div', { class: 'chips' }, (kind === 'gold' ? [24, 22, 18, 14] : [999, 925]).map((p) => h('button', { class: `chipbtn ${p === purity ? 'on' : ''}`, onclick: () => { purity = p; draw(); } }, kind === 'gold' ? `${p}K` : String(p)))));
    } else if (kind === 'fd') parts.push(inp('amount', 'Amount deposited', 'text', 'decimal'), inp('rate', 'Interest rate % a year', 'text', 'decimal'), inp('start', 'Start date', 'date'), inp('maturity', 'Maturity date', 'date'));
    else parts.push(inp('value', 'Value today', 'text', 'decimal'));
    form.replaceChildren(...parts);
  };
  draw();
  const save = async () => {
    const p = { kind, purity }; for (const [k, el] of Object.entries(f)) p[k] = el.value;
    try { await api('networth.add', p); soundAdd(); close(); toast('Added — your PC will add it'); render(true); } catch (e) { err.textContent = e.message; }
  };
  put(body, chips, form, err, h('button', { class: 'btn primary', style: { width: '100%', marginTop: '8px' }, onclick: save }, 'Save'));
}
function todoSheet(t, label, t12) {
  const { body, close } = sheet(t.title);
  put(body,
    h('p', { class: 'muted', text: [t.due ? `Due ${label(t.due)}${t.time ? ` at ${t12(t.time)}` : ''}` : 'No date', t.repeatLabel, t.project?.name || 'Inbox', `Priority ${t.priority}`].filter(Boolean).join(' · ') }),
    t.notes ? h('p', { text: t.notes }) : null,
    t.subtaskList?.length ? h('div', { class: 'card' }, t.subtaskList.map((s) => h('div', { class: 'item' }, h('span', { text: s.done ? '☑' : '☐' }), h('span', { text: s.title })))) : null,
    h('div', { class: 'row wrap' },
      h('button', { class: 'btn primary', onclick: async () => { await api('todo.done', { uid: t.uid, title: t.title }); soundDone(); close(); toast('Done'); render(true); } }, 'Done'),
      h('button', { class: 'btn light', onclick: async () => { await api('todo.snooze', { uid: t.uid, title: t.title }); close(); toast('Moved to tomorrow'); render(true); } }, 'Move to tomorrow')),
    h('p', { class: 'muted', text: 'Edit details, subtasks and reminders on your PC.' }));
}

function sheet(title) {
  const body = h('div');
  const close = () => { scrim.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const scrim = h('div', { class: 'scrim', onclick: (e) => { if (e.target === scrim) close(); } }, h('div', { class: 'sheet', role: 'dialog', 'aria-label': title }, h('div', { class: 'grab' }), h('h2', { text: title }), body));
  document.addEventListener('keydown', onKey);
  sheetRoot.replaceChildren(scrim);
  return { body, close };
}

async function addExpense(existing = null) {
  if (state.me?.role !== 'owner') { toast('Only the owner can add expenses'); return; }
  if (!state.cats.length) state.cats = await api('exp.categories');
  if (!state.currencies.length) state.currencies = await api('fin.currencies');
  const { body, close } = sheet(existing ? 'Edit expense' : 'Add expense');
  let lastCur = state.settings?.baseCurrency || 'CAD';
  try { lastCur = localStorage.getItem('maya.lastCurrency') || lastCur; } catch { /* ignore */ }
  const amount = h('input', { type: 'text', inputmode: 'decimal', placeholder: '0.00', value: existing ? existing.amount : '', 'aria-label': 'Amount' });
  const cur = h('select', { 'aria-label': 'Currency' }, state.currencies.map((c) => h('option', { value: c.code, selected: c.code === (existing?.currency || lastCur) }, c.code)));
  let catId = existing?.category_id || state.cats.find((c) => c.name === 'Groceries')?.id;
  const chips = h('div', { class: 'chips' });
  const drawChips = () => chips.replaceChildren(...state.cats.filter((c) => !['Loan interest', 'Loan charges'].includes(c.name)).map((c) =>
    h('button', { class: c.id === catId ? 'on' : '', type: 'button', onclick: () => { catId = c.id; drawChips(); } }, icon(c.name), c.name)));
  drawChips();
  let pay = existing?.payment_method || (() => { try { return localStorage.getItem('maya.lastPayment') || 'card'; } catch { return 'card'; } })();
  const payChips = h('div', { class: 'chips' });
  const drawPay = () => payChips.replaceChildren(...[['cash', '💵', 'Cash'], ['card', '💳', 'Card'], ['other', '🔁', 'Other']].map(([v, ic, l]) =>
    h('button', { class: v === pay ? 'on' : '', type: 'button', onclick: () => { pay = v; drawPay(); } }, ic, l)));
  drawPay();
  const date = h('input', { type: 'date', value: existing?.date || today(), max: today() });
  const desc = h('input', { type: 'text', placeholder: 'What was it for? (optional)', maxLength: 500, value: existing?.description || '' });
  const err = h('p', { class: 'err' });
  const save = h('button', { class: 'btn primary', onclick: async () => {
    err.textContent = ''; save.disabled = true;
    const payload = { date: date.value, amount: amount.value.trim(), currency: cur.value, categoryId: catId, paymentMethod: pay, description: desc.value.trim() || undefined };
    try {
      if (existing) await api('exp.update', { id: existing.id, ...payload }); else await api('exp.add', payload);
      try { localStorage.setItem('maya.lastCurrency', cur.value); localStorage.setItem('maya.lastPayment', pay); } catch { /* ignore */ }
      close(); toast(existing ? 'Expense updated' : 'Expense added'); render();
    } catch (e) { err.textContent = e.message; save.disabled = false; }
  } }, existing ? 'Save changes' : 'Add expense');
  put(body, h('div', { class: 'amountin' }, amount, cur), h('div', { class: 'muted small', style: { margin: '0 4px 8px' }, text: 'Expense type' }), chips,
    h('div', { class: 'muted small', style: { margin: '0 4px 8px' }, text: 'Paid by' }), payChips,
    h('label', { class: 'field' }, 'Date', date), h('label', { class: 'field' }, 'Description', desc), err, save,
    existing ? h('button', { class: 'btn light', style: { marginTop: '10px' }, onclick: async () => {
      if (!confirm('Delete this expense?')) return;
      try { await api('exp.remove', { id: existing.id }); close(); toast('Expense deleted'); render(); } catch (e) { err.textContent = e.message; }
    } }, 'Delete') : null);
  setTimeout(() => amount.focus(), 250);
}

function cashSheet(currency) {
  const { body, close } = sheet('Cash in hand');
  let kind = 'add';
  const amt = h('input', { type: 'text', inputmode: 'decimal', placeholder: '0.00', 'aria-label': 'Amount' });
  const note = h('input', { type: 'text', placeholder: 'e.g. ATM withdrawal', maxLength: 200 });
  const err = h('p', { class: 'err' });
  const help = h('p', { class: 'muted tiny' });
  const btn = h('button', { class: 'btn primary' });
  const kinds = h('div', { class: 'chips' });
  const draw = () => {
    kinds.replaceChildren(...[['add', '➕', 'Add cash'], ['set', '🧮', 'I counted my cash']].map(([v, ic, l]) => h('button', { class: v === kind ? 'on' : '', type: 'button', onclick: () => { kind = v; draw(); } }, ic, l)));
    help.textContent = kind === 'add' ? 'Money you withdrew or received. It is added to your cash in hand.' : 'The exact amount in your wallet right now. It becomes the new starting point.';
    btn.textContent = kind === 'add' ? 'Add cash' : 'Save amount';
    note.placeholder = kind === 'add' ? 'e.g. ATM withdrawal' : 'e.g. counted wallet';
  };
  draw();
  btn.onclick = async () => {
    btn.disabled = true; err.textContent = '';
    try { await api(kind === 'add' ? 'cash.add' : 'cash.set', { currency, amount: amt.value.trim(), note: note.value.trim() || undefined }); close(); toast(kind === 'add' ? 'Cash added' : 'Cash in hand updated'); render(); } catch (x) { err.textContent = x.message; btn.disabled = false; }
  };
  put(body, kinds, h('div', { class: 'amountin' }, amt, h('b', { text: currency })), help, h('label', { class: 'field' }, 'Note', note), err, btn);
  setTimeout(() => amt.focus(), 250);
}

function settingsSheet() {
  const st = local.status();
  const { body, close } = sheet('Sync');
  const row = (k, v) => h('div', { class: 'spread', style: { padding: '7px 0', borderTop: '1px solid var(--line)' } }, h('span', { class: 'muted', text: k }), h('b', { text: v }));
  put(body,
    row('Phone app', APP_VERSION), row('MAYA on PC', local._data()?.view?.appVersion || '—'),
    row('Repository', st.repo || '—'), row('Last sync', ago(st.lastSyncAt)), row('Waiting to send', String(st.pending)), row('PC figures from', st.viewAt ? ago(st.viewAt) : 'not yet'),
    st.lastError ? h('div', { class: 'alert', text: st.lastError }) : null,
    st.lastError && /rejected|permission|not found|not accessible/i.test(st.lastError) ? h('p', { class: 'muted small', text: 'The GitHub access key has probably expired or was changed. On your PC: MAYA → Home → iPhone app → Change key, then “Set up iPhone” and paste the new code here (Remove from this phone → set up again). Unsynced changes are lost when you remove, so copy them first.' }) : null,
    h('button', { class: 'btn primary', onclick: () => { close(); syncNow(true); } }, 'Sync now'),
    h('p', { class: 'muted tiny', style: { marginTop: '12px' }, text: 'Your data is encrypted on this phone before it is uploaded; GitHub only stores unreadable files. The key stays on your PC and this phone.' }),
    h('button', { class: 'btn light', style: { marginTop: '6px' }, onclick: async () => {
      const n = local.status().pending;
      if (!confirm(n ? `${n} change(s) have not synced yet and will be lost. Remove MAYA data from this phone?` : 'Remove MAYA data and the sync key from this phone?')) return;
      await local.forget(); close(); renderSetup();
    } }, 'Remove from this phone'));
}

// ---------------------------------------------------------------- Setup
const standalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

function setupFromLink(code) {
  // Opened from the PC's QR code in Safari. iPhone keeps Home Screen apps separate from Safari,
  // so the code is copied here and pasted inside the Home Screen app.
  sheetRoot.replaceChildren();
  const copyBtn = h('button', { class: 'btn primary', onclick: async () => {
    try { await navigator.clipboard.writeText(code); copyBtn.textContent = 'Copied ✓'; } catch { box.style.display = 'block'; box.select(); toast('Select and copy the code'); }
  } }, 'Copy setup code');
  const box = h('textarea', { class: 'codebox', readonly: true, rows: 4, style: { display: 'none' } }); box.value = code;
  clear(app).append(h('div', { class: 'pair' }, h('div', { class: 'card' },
    h('div', { class: 'logo', text: 'M' }), h('h2', { text: 'Install MAYA', style: { margin: '4px 0' } }),
    h('ol', { class: 'steps' },
      h('li', {}, h('b', { text: 'Copy the setup code ' }), copyBtn),
      h('li', { text: 'Tap the Share button (square with arrow) → “Add to Home Screen” → Add.' }),
      h('li', { text: 'Open MAYA from your Home Screen and tap “Paste setup code”.' })),
    box,
    h('p', { class: 'muted tiny', style: { marginTop: '12px' }, text: 'The setup code unlocks your data. Do not share it. After setup you can clear it from the clipboard by copying something else.' }),
    h('button', { class: 'btn light', style: { marginTop: '6px' }, onclick: () => { history.replaceState(null, '', location.pathname); pasteSetup(code); } }, 'Use MAYA here in Safari instead'))));
}

function renderSetup(message) {
  sheetRoot.replaceChildren();
  const input = h('textarea', { class: 'codebox', rows: 4, placeholder: 'Paste the setup code here', 'aria-label': 'Setup code', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false' });
  const err = h('p', { class: 'err', text: message || '' });
  clear(app).append(h('div', { class: 'pair' }, h('div', { class: 'card' },
    h('div', { class: 'logo', text: 'M' }), h('h2', { text: 'Welcome to MAYA', style: { margin: '4px 0' } }),
    h('p', { class: 'muted small', text: 'On your PC open MAYA → Home → iPhone app → Set up iPhone, scan the QR code with the Camera, then copy the code and paste it here.' }),
    h('button', { class: 'btn primary', onclick: async () => {
      try { const t = await navigator.clipboard.readText(); input.value = t; await pasteSetup(t.trim(), err); } catch { input.focus(); err.textContent = 'Long-press the box below and choose Paste.'; }
    } }, 'Paste setup code'),
    h('div', { style: { height: '10px' } }), input, err,
    h('button', { class: 'btn light', onclick: () => pasteSetup(input.value.trim(), err) }, 'Continue'),
    h('p', { class: 'muted tiny', style: { marginTop: '14px' }, text: 'Works without the PC: your iPhone keeps its own copy and syncs end-to-end encrypted through your private GitHub repository.' }))));
}

async function pasteSetup(code, errEl) {
  try {
    if (!code) throw new Error('Paste the setup code first');
    await local.setup(code);
    persist();
    clear(app).append(h('div', { class: 'pair' }, h('div', { class: 'card' }, h('div', { class: 'logo', text: 'M' }), h('h2', { text: 'Syncing your data…' }), h('div', { class: 'skeleton' }))));
    try { await local.sync(); } catch (e) { toast(e.kind === 'offline' ? 'Offline — MAYA will sync when you are online' : e.message); }
    try { await navigator.clipboard.writeText(''); } catch { /* ignore */ }
    await start();
  } catch (e) { const msg = /setup code/i.test(e.message) ? 'That is not a MAYA setup code. Copy it again from MAYA on your PC.' : e.message; if (errEl) errEl.textContent = msg; else renderSetup(msg); }
}

async function start() {
  const m = /[#&]setup=([^&]{40,})/.exec(location.hash);
  const configured = await local.init();
  if (m && !configured) {
    if (standalone()) { history.replaceState(null, '', location.pathname); await pasteSetup(m[1]); return; }
    setupFromLink(m[1]); return;
  }
  if (m) history.replaceState(null, '', location.pathname);
  if (!configured) { renderSetup(); return; }
  state.me = await api('mobile.me');
  state.settings = await api('fin.settings');
  render();
  syncNow();
}

// Sync when the app comes back to the foreground or the network returns, and every few minutes while open.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && local.status().configured) syncNow(); });
window.addEventListener('online', () => { if (local.status().configured) syncNow(); });
setInterval(() => { if (document.visibilityState === 'visible' && local.status().configured) syncNow(); }, 3 * 60 * 1000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
start();
