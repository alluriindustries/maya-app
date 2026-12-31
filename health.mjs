// Phone: Health today — meals (type or use the keyboard microphone), nutrients against your targets, and blood
// pressure readings. The PC keeps everything; what you add here is worked out at once with the same nutrition engine
// (nutrition.js) and added by the PC once. App helpers come in through ctx.
import { startScanner } from './barcode.mjs';
const NE = () => globalThis.MayaNutrition;
const QSHORT = { label: '✓ label', own: '✓ your food', recipe: 'recipe', estimate: 'estimate' };
const localDay = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const nowTime = () => new Date().toTimeString().slice(0, 5);
const fmt = (v, unit) => `${v >= 100 ? Math.round(v).toLocaleString('en-CA') : Math.round(v * 10) / 10}${unit === 'kcal' ? '' : ` ${unit}`}`;

/** Today's totals: the PC's day plus meals still waiting to sync, worked out here. */
function todayFrom(v) {
  const N = NE(); const t = localDay();
  const pc = (v.meals?.days || []).find((d) => d.date === t) || null;
  const foods = v.meals?.foods || []; const edits = v.pendingEdits || {};
  const pending = (v.pendingMeals || []).filter((m) => m.date === t).map((m) => ({ ...m, parsed: N.parseMeal(m.text, foods) }));
  const prof = { ...(v.meals?.profile || {}) }; prof.overrides = { ...(prof.overrides || {}) };
  for (const [k, val] of Object.entries(v.pendingTargets || {})) { if (k === 'protein') prof.protein = val || 150; else if (k === 'kcal') prof.kcal = val; else prof.overrides[k] = val; }
  const tg = N.targets(prof);
  const totals = {}; for (const k of N.KEYS) totals[k] = 0;
  for (const s of pc?.summary || []) totals[s.key] = s.have;
  // a meal changed or deleted here: take the PC's numbers for it out, and add the new reading
  const meals = [];
  for (const m of pc?.meals || []) {
    const e = edits[m.uid]; if (!e) { meals.push(m); continue; }
    for (const k of N.KEYS) totals[k] -= (m.nutrients && m.nutrients[k]) || 0;
    if (e.t === 'meal.update') { const r = N.parseMeal(e.text, foods); const n = N.addUp(r.items); for (const k of N.KEYS) totals[k] += n[k] || 0;
      meals.push({ ...m, text: e.text, time: e.time, kcal: Math.round(n.kcal), protein: Math.round(n.protein * 10) / 10, unknown: r.unknown, quality: N.mealQuality(r.items), waiting: true }); }
  }
  const extra = N.addUp(pending.flatMap((p) => p.parsed.items));
  for (const k of N.KEYS) totals[k] = Math.max(0, totals[k] + (extra[k] || 0));
  const w = pc?.water || { ml: 0, target: v.meals?.waterTarget || 3000 };
  const water = { ml: w.ml + (v.pendingWater || []).filter((x) => x.date === t).reduce((a, x) => a + x.ml, 0), target: w.target || v.meals?.waterTarget || 3000 };
  return { date: t, meals, pending, summary: N.daySummary(totals, tg, prof), tg, water };
}

export async function healthPhoneView(ctx) {
  const { h, api, go, ico, P, syncChipEl, addPill, render } = ctx;
  const bar = h('div', { class: 'bar' }, h('button', { class: 'chip', 'aria-label': 'Back', onclick: () => go('home') }, ico(P.back, 16)), h('h1', { text: 'Health today' }), syncChipEl());
  let v; try { v = await api('health.view'); } catch (e) { return h('div', {}, bar, h('div', { class: 'card' }, h('div', { class: 'empty', text: e.message }))); }
  if (!NE()) return h('div', {}, bar, h('div', { class: 'card' }, h('div', { class: 'empty', text: 'Close and reopen MAYA to finish updating.' })));
  const d = todayFrom(v); const S = Object.fromEntries(d.summary.map((x) => [x.key, x]));
  const prot = S.protein; const kcal = S.kcal;
  const started = !!(d.meals.length || d.pending.length);
  const barRow = (x) => {
    const pct = x.pct ?? 0; const over = x.kind === 'limit' && x.pct > 100; const red = over || (started && x.low);
    return h('div', { class: 'nu-row', role: 'button', tabindex: 0, 'aria-label': `${x.name}: set your target`, onclick: () => targetSheet(ctx, x) }, h('div', { class: 'spread' }, h('span', { class: `small ${red ? 'bad-text' : ''}`, text: `${x.name}${x.yours ? ' ✎' : ''}` }),
      h('span', { class: `tiny ${red ? 'bad-text' : 'muted'}`, text: x.target ? `${fmt(x.have, x.unit)} / ${fmt(x.target, x.unit)}${x.kind === 'limit' ? ' max' : ''}` : fmt(x.have, x.unit) })),
      x.target ? h('div', { class: 'nu-bar' }, h('div', { class: red ? 'over' : pct >= 100 ? 'full' : '', style: { width: `${Math.min(100, pct)}%` } })) : null);
  };
  const macros = ['kcal', 'protein', 'carbs', 'fat', 'fibre', 'sugar', 'satfat', 'sodium'].map((k) => S[k]);
  const micros = d.summary.filter((x) => !macros.includes(x));
  const low = d.summary.filter((x) => x.low && x.key !== 'kcal' && x.key !== 'protein').sort((a, b) => a.pct - b.pct);
  const wpct = Math.round((d.water.ml / d.water.target) * 100);
  const addW = async (ml) => { try { await api('water.add', { ml }); ctx.soundAdd(); render(true); } catch (e) { ctx.toast(e.message); } };
  const undoW = async () => { try { await api('water.undo'); render(true); } catch (e) { ctx.toast(e.message); } };
  const mealRow = (m, waiting) => h('div', { class: 'item', role: 'button', tabindex: 0, onclick: () => mealSheet(ctx, v, m) }, h('div', { style: { minWidth: 0, flex: 1 } }, h('div', { class: 't', text: m.text }),
    h('div', { class: 'muted tiny', text: [m.time, `${m.kcal} kcal`, `${m.protein} g protein`, QSHORT[m.quality] || null, waiting || m.waiting ? 'waiting for your PC' : null, m.unknown.length ? `not found: ${m.unknown.join(', ')}` : null].filter(Boolean).join(' · ') })),
    h('span', { class: 'muted tiny', text: 'Edit' }));
  const lastBp = [...v.pendingBp.map((b) => ({ ...b, waiting: true })), ...(v.bp || [])][0];

  return h('div', {}, bar,
    h('div', { class: 'card nwhero' },
      h('div', { class: 'muted small', text: 'Protein today' }),
      h('div', { class: 'nwbig', text: `${Math.round(prot.have)} g` }),
      h('div', { class: 'nu-bar big' }, h('div', { class: prot.pct >= 100 ? 'full' : '', style: { width: `${Math.min(100, prot.pct || 0)}%` } })),
      h('div', { class: 'spread nwnet' }, h('b', { text: prot.left > 0 ? `${Math.round(prot.left)} g to go` : 'Target reached 🎉' }), h('span', { class: 'muted small', text: `of ${prot.target} g` })),
      h('div', { class: 'spread' }, h('span', { class: 'muted small', text: 'Calories' }), h('span', { class: 'small', text: `${Math.round(kcal.have).toLocaleString('en-CA')} / ${kcal.target.toLocaleString('en-CA')}` }))),
    low.length && started ? h('div', { class: 'insight low' }, h('span', { text: '🔴' }), h('div', { class: 'small' }, h('div', { class: 'muted tiny', text: 'Under 60% of your target today' }), h('b', { class: 'bad-text', text: low.map((x) => x.name.replace(/ \(.*\)/, '')).join(', ') }))) : null,
    h('div', { class: 'card water' }, h('div', { class: 'spread' }, h('div', { class: 'td-h', text: '💧 Water' }), h('span', { class: 'small', text: `${(d.water.ml / 1000).toFixed(2).replace(/0$/, '')} / ${d.water.target / 1000} L` })),
      h('div', { class: 'nu-bar big water' }, h('div', { class: wpct >= 100 ? 'full' : '', style: { width: `${Math.min(100, wpct)}%` } })),
      h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } }, h('button', { class: 'pillbtn', onclick: () => addW(250) }, '+ Glass 250 ml'), h('button', { class: 'pillbtn', onclick: () => addW(500) }, '+ Bottle 500 ml'),
        h('button', { class: 'pillbtn', onclick: () => addW(750) }, '+ 750 ml'), (v.pendingWater || []).length ? h('button', { class: 'pillbtn ghost', onclick: undoW }, 'Undo') : null)),
    h('div', { class: 'card' }, h('div', { class: 'td-h', text: 'Meals today' }),
      d.meals.length || d.pending.length ? [
        ...d.meals.map((m) => mealRow(m, false)),
        ...d.pending.map((m) => { const t = NE().addUp(m.parsed.items); return mealRow({ uid: m.uid, text: m.text, time: m.time, kcal: Math.round(t.kcal), protein: Math.round(t.protein * 10) / 10, unknown: m.parsed.unknown, quality: NE().mealQuality(m.parsed.items) }, true); }),
      ] : h('div', { class: 'empty', text: 'Nothing yet. Tap + Meal and say what you had.' })),
    h('div', { class: 'card' }, h('div', { class: 'td-h', text: 'Today’s nutrients' }), h('p', { class: 'muted tiny', text: 'Tap a nutrient to set your own target. Red: under 60% of it.' }), macros.map(barRow),
      h('details', low.length && started ? { open: true } : {}, h('summary', { class: 'small muted', text: 'Vitamins and minerals' }), micros.map(barRow))),
    h('div', { class: 'card' }, h('div', { class: 'spread' }, h('div', { class: 'td-h', text: 'Blood pressure' }), h('button', { class: 'pillbtn', onclick: () => bpSheet(ctx) }, '+ Add')),
      lastBp ? h('div', { class: 'item' }, h('div', {}, h('b', { style: { fontSize: '20px' }, text: `${lastBp.sys}/${lastBp.dia}` }), h('div', { class: 'muted tiny', text: [lastBp.date, lastBp.time, lastBp.pulse ? `pulse ${lastBp.pulse}` : null, lastBp.waiting ? 'waiting for your PC' : lastBp.level].filter(Boolean).join(' · ') })))
        : h('div', { class: 'empty', text: 'No readings yet.' }),
      (v.bp || []).slice(lastBp?.waiting ? 0 : 1, 6).map((b) => h('div', { class: 'spread tiny muted', style: { padding: '4px 0' } }, h('span', { text: `${b.date}${b.time ? ` ${b.time}` : ''}` }), h('span', { text: `${b.sys}/${b.dia}${b.pulse ? ` · ${b.pulse}` : ''}` })))),
    h('p', { class: 'muted tiny', style: { textAlign: 'center' }, text: 'Typical values from USDA food data; home-style dishes are estimates. Add your own foods on the PC (Health › Meals).' }),
    addPill(() => mealSheet(ctx, v), '+ Meal'));
}

function mealSheet(ctx, v, editing) {
  const { h, api, sheet, put, soundAdd, toast, render } = ctx;
  const { body, close } = sheet(editing ? 'Change this meal' : 'What did you eat?');
  const ta = h('textarea', { rows: 3, placeholder: 'e.g. 150 g quinoa with a katori of chicken curry', 'aria-label': 'What you ate', style: { width: '100%', fontSize: '17px' }, value: editing ? editing.text : '' });
  const time = h('input', { type: 'time', value: editing ? editing.time || '' : nowTime(), 'aria-label': 'Time' });
  const usual = v.meals?.usual || []; const tags = v.meals?.tags || NE().TAGS || [];
  const addText = (t) => { const cur = ta.value.trim(); ta.value = cur ? `${cur.replace(/[,\s]+$/, '')}, ${t}` : t; show(); };
  const morning = new Date().getHours() < 11;
  const pick = h('select', { 'aria-label': 'My usual', onchange: () => { const u = usual[Number(pick.value)]; if (u) { ta.value = u.text; show(); } } },
    h('option', { value: '', text: 'My usual…' }), ...usual.map((u, i) => h('option', { value: String(i), text: `${u.name}${u.morning ? ' (breakfast)' : ''}` })));
  const prev = h('div', { class: 'small' }); const err = h('p', { class: 'err' });
  const show = () => {
    const t = ta.value.trim(); if (!t) { prev.replaceChildren(); return; }
    const r = NE().parseMeal(t, v.meals?.foods || []); const tot = NE().addUp(r.items);
    prev.replaceChildren(...r.items.map((i) => h('div', { class: 'spread tiny', style: { padding: '3px 0' } }, h('span', { text: `${i.name}${i.grams ? ` · ${i.grams} g` : i.count ? ` × ${i.count}` : ''}` }), h('span', { class: 'muted', text: `${Math.round(i.nutrients.protein || 0)} g protein` }))),
      ...r.unknown.map((u) => h('button', { class: 'tag bad', type: 'button', onclick: () => newFoodSheet(ctx, v, u) }, `Not found: “${u}” — add it`)),
      ...(r.items.length ? [h('div', { class: 'spread small', style: { marginTop: '6px' } }, h('b', { text: `${Math.round(tot.kcal)} kcal` }), h('b', { text: `${Math.round(tot.protein)} g protein` }))] : []));
  };
  ta.addEventListener('input', show);
  const m0 = !editing && morning ? usual.findIndex((u) => u.morning) : -1;
  if (m0 >= 0) { pick.value = String(m0); ta.value = usual[m0].text; }
  const save = async () => { try {
    if (editing) await api('meal.update', { uid: editing.uid, text: ta.value, time: time.value }); else await api('meal.add', { text: ta.value, time: time.value });
    soundAdd(); close(); toast(editing ? 'Meal changed' : 'Meal added'); render(true); } catch (e) { err.textContent = e.message; } };
  const del = async () => { if (!confirm('Delete this meal?')) return; try { await api('meal.delete', { uid: editing.uid }); close(); toast('Meal deleted'); render(true); } catch (e) { err.textContent = e.message; } };
  put(body, usual.length ? pick : null, h('p', { class: 'muted tiny', text: m0 >= 0 ? 'Your usual breakfast is filled in. Change it, or tap the microphone and just say it.' : 'Tip: tap the microphone on the keyboard and just say it.' }), ta,
    h('div', { class: 'tagrow' }, tags.map(([label, text]) => h('button', { class: 'tag', type: 'button', onclick: () => addText(text) }, `#${label}`))),
    h('button', { class: 'linkbtn', type: 'button', style: { margin: '2px 0 6px' }, onclick: () => newFoodSheet(ctx, v, '') }, '＋ New food: scan a barcode, a label or your recipe'),
    h('label', { class: 'lbl' }, h('span', { class: 'muted small', text: 'Time' }), time), prev, err,
    h('button', { class: 'btn primary', style: { width: '100%', marginTop: '8px' }, onclick: save }, editing ? 'Save changes' : 'Add meal'),
    editing ? h('button', { class: 'btn', style: { width: '100%', marginTop: '8px', color: '#e11d48' }, onclick: del }, 'Delete meal') : null);
  show();
  if (!editing && m0 < 0) setTimeout(() => ta.focus(), 250);
}

function targetSheet(ctx, x) {
  const { h, api, sheet, put, toast, render } = ctx;
  const { body, close } = sheet(`${x.name.replace(/ \(.*\)/, '')} target`);
  const inp = h('input', { type: 'text', inputmode: 'decimal', value: x.target != null ? String(x.target) : '', 'aria-label': `Your target in ${x.unit}`, style: { fontSize: '22px', width: '100%' } });
  const err = h('p', { class: 'err' });
  const save = async (value) => { try { await api('nutrition.target', { key: x.key, value }); close(); toast('Target saved'); render(true); } catch (e) { err.textContent = e.message; } };
  put(body, h('p', { class: 'muted small', text: `Today: ${fmt(x.have, x.unit)}.${x.reference ? ` Usual amount: ${fmt(x.reference, x.unit)} a day.` : ''}` }),
    h('label', { class: 'lbl' }, h('span', { class: 'muted small', text: `Your target (${x.unit} a day)` }), inp), err,
    h('button', { class: 'btn primary', style: { width: '100%', marginTop: '8px' }, onclick: () => save(inp.value.trim()) }, 'Save target'),
    x.yours ? h('button', { class: 'btn', style: { width: '100%', marginTop: '8px' }, onclick: () => save(null) }, 'Use the usual amount') : null);
  setTimeout(() => { inp.focus(); inp.select(); }, 250);
}

function bpSheet(ctx) {
  const { h, api, sheet, put, soundAdd, toast, render } = ctx;
  const { body, close } = sheet('Blood pressure');
  const num = (label, ph) => h('input', { type: 'text', inputmode: 'numeric', placeholder: ph, 'aria-label': label, style: { fontSize: '22px', width: '100%' } });
  const sys = num('Top number', 'Top (e.g. 122)'); const dia = num('Bottom number', 'Bottom (e.g. 80)'); const pulse = num('Pulse', 'Pulse (optional)');
  const date = h('input', { type: 'date', value: localDay(), 'aria-label': 'Date' }); const time = h('input', { type: 'time', value: nowTime(), 'aria-label': 'Time' });
  const err = h('p', { class: 'err' });
  const save = async () => { try { await api('bp.add', { sys: sys.value.trim(), dia: dia.value.trim(), pulse: pulse.value.trim(), date: date.value, time: time.value }); soundAdd(); close(); toast('Reading added'); render(true); } catch (e) { err.textContent = e.message; } };
  put(body, h('div', { class: 'row', style: { gap: '8px' } }, sys, dia), pulse, h('div', { class: 'row', style: { gap: '8px' } }, date, time), err,
    h('button', { class: 'btn primary', style: { width: '100%', marginTop: '8px' }, onclick: save }, 'Save'));
  setTimeout(() => sys.focus(), 250);
}

/** The Home card: protein so far and what is left. */
export function healthCard(ctx, view) {
  const { h, go } = ctx;
  if (!view?.health || !NE()) return null;
  try {
    const v = { ...view.health, pendingMeals: [], pendingBp: [] };
    const d = todayFrom(v); const p = d.summary.find((x) => x.key === 'protein');
    return h('div', { class: 'insight', onclick: () => go('health') }, h('span', { text: '🍽️' }), h('div', { class: 'small' }, h('div', { class: 'muted tiny', text: 'Health today' }),
      h('b', { text: d.meals.length ? `${Math.round(p.have)} g protein · ${Math.round(p.left || 0)} g to go` : 'Log a meal or blood pressure' })), h('button', { class: 'pillbtn' }, 'Open'));
  } catch { return null; }
}


// ---------------------------------------------------------------- new foods: barcode, label, recipe
function newFoodSheet(ctx, v, name) {
  const { h, sheet, put } = ctx;
  const { body, close } = sheet(name ? `Add “${name}”` : 'Add a food');
  const opt = (icon, title, sub, fn) => h('button', { class: 'choice', type: 'button', onclick: () => { close(); setTimeout(fn, 280); } }, h('span', { class: 'choice-ic', text: icon }), h('span', {}, h('b', { text: title }), h('span', { class: 'muted tiny', text: sub })));
  put(body,
    opt('▥', 'Scan the barcode', 'Packaged food: point the camera at it. Exact numbers from the label.', () => scanSheet(ctx, v, name)),
    opt('≣', 'Type the Nutrition Facts', 'Copy the numbers from the package, about 30 seconds.', () => labelSheet(ctx, v, { name })),
    opt('🍲', 'Your recipe', 'Home cooking: list the ingredients once, MAYA works out each serving.', () => recipeSheet(ctx, v, { name })));
}

async function lookup(code) {
  let res;
  try { res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=code,product_name,generic_name,brands,serving_size,serving_quantity,serving_quantity_unit,nutriments`); }
  catch { throw new Error('Could not reach Open Food Facts. Check the internet, or type the label in.'); }
  if (res.status === 404) return { code, found: false };
  if (!res.ok) throw new Error(`Open Food Facts did not answer (${res.status}). Try again, or type the label in.`);
  const r = NE().fromOpenFoodFacts(await res.json().catch(() => null), code);
  return r ? { found: true, ...r } : { code, found: false };
}

function scanSheet(ctx, v, name) {
  const { h, sheet, put, toast } = ctx;
  const { body, close } = sheet('Scan the barcode');
  const video = h('video', { class: 'scan-video', playsinline: true, muted: true, autoplay: true, 'aria-label': 'Camera' });
  const msg = h('p', { class: 'muted tiny', text: 'Hold the barcode inside the box, about a hand away, in good light.' });
  const code = h('input', { type: 'text', inputmode: 'numeric', maxlength: 14, placeholder: 'or type the numbers under the bars', 'aria-label': 'Barcode number' });
  const err = h('p', { class: 'err' });
  let stop = () => {};
  const found = async (c) => {
    stop(); msg.textContent = `Barcode ${c} — looking it up…`; err.textContent = '';
    try {
      const r = await lookup(c);
      close();
      setTimeout(() => {
        if (!r.found || r.empty) { toast(r.found ? 'Found, but without nutrition numbers — type the label' : 'Not in Open Food Facts yet — type the label'); labelSheet(ctx, v, { name: r.name || name, barcode: c }); }
        else labelSheet(ctx, v, { name: r.name, servingText: r.servingText, servingG: r.servingG, per: r.per, barcode: c, fromScan: true });
      }, 280);
    } catch (e) { err.textContent = e.message; }
  };
  const go = () => { const c = code.value.replace(/\D/g, ''); if (!/^\d{8,14}$/.test(c)) { err.textContent = 'A barcode has 8 to 14 digits'; return; } found(c); };
  put(body, h('div', { class: 'scan-box' }, video, h('div', { class: 'scan-guide' })), msg,
    h('div', { class: 'row', style: { gap: '8px' } }, code, h('button', { class: 'btn', type: 'button', onclick: go }, 'Look up')), err,
    h('p', { class: 'muted tiny', text: 'Only the barcode number is sent, to Open Food Facts (a free, open food database).' }));
  startScanner(video, found, (m) => { msg.textContent = m; }).then((s) => { stop = s; });
  // stop the camera when the sheet closes
  const scrim = body.closest('.scrim');
  if (scrim) new MutationObserver((_, o) => { if (!scrim.isConnected) { stop(); o.disconnect(); } }).observe(document.body, { childList: true, subtree: true });
}

function labelSheet(ctx, v, pre = {}) {
  const { h, api, sheet, put, toast, render } = ctx;
  const N = NE();
  const { body, close } = sheet(pre.fromScan ? 'Check and save' : 'Nutrition Facts');
  const inp = (val, ph, mode = 'decimal') => h('input', { type: 'text', inputmode: mode, value: val ?? '', placeholder: ph });
  const nm = inp(pre.name || '', 'e.g. Liberté kefir 0%', 'text'); const al = inp('', 'e.g. kefir, 0% kefir', 'text');
  const st = inp(pre.servingText || '', 'e.g. 1 cup (250 mL)', 'text'); const sg = inp(pre.servingG, 'e.g. 250');
  const lab = (t, el) => h('label', { class: 'lbl' }, h('span', { class: 'muted small', text: t }), el);
  const ins = {}; const row = ([k, label, unit]) => { ins[k] = inp(pre.per?.[k], unit); return h('label', { class: 'lblrow' }, h('span', { class: 'small', text: label }), ins[k]); };
  const main = N.LABEL_FIELDS.slice(0, 9); const more = N.LABEL_FIELDS.slice(9);
  const err = h('p', { class: 'err' });
  const save = async () => {
    const per = {}; for (const [k, el] of Object.entries(ins)) if (el.value.trim() !== '') per[k] = el.value.trim();
    try { const r = await api('food.label', { name: nm.value, aliases: al.value, servingText: st.value, servingG: sg.value.trim(), per, barcode: pre.barcode || null }); close(); toast(`${r.food.name} saved`); render(true); } catch (e) { err.textContent = e.message; }
  };
  put(body, pre.fromScan ? h('p', { class: 'small', style: { color: '#16a34a' }, text: 'Found it. Check the numbers against your package, then save.' }) : h('p', { class: 'muted tiny', text: 'Copy the amounts for one serving, as printed on the package.' }),
    lab('Name', nm), lab('Other words you use (optional)', al), h('div', { class: 'row two' }, lab('Serving size, as printed', st), lab('Serving in g or mL', sg)), h('div', { class: 'card flat' }, main.map(row)), h('details', {}, h('summary', { class: 'small muted', text: 'Vitamins and minerals (optional)' }), h('div', { class: 'card flat' }, more.map(row))), err,
    h('button', { class: 'btn primary', style: { width: '100%', marginTop: '8px' }, onclick: save }, 'Save food'));
}

function recipeSheet(ctx, v, pre = {}) {
  const { h, api, sheet, put, toast, render } = ctx;
  const N = NE();
  const { body, close } = sheet('Your recipe');
  const nm = h('input', { type: 'text', value: pre.name || '', placeholder: 'e.g. My tomato pappu' });
  const ing = h('textarea', { rows: 6, style: { width: '100%', fontSize: '16px' }, placeholder: 'Ingredients as they go in the pot:\n250 g toor dal\n3 tomatoes, 1 onion\n1 tbsp oil, 1 tsp mustard seeds\nhalf tsp turmeric, 1 tsp salt' });
  const sv = h('input', { type: 'text', inputmode: 'decimal', value: '4', 'aria-label': 'Servings' });
  const sn = h('input', { type: 'text', value: 'katori', 'aria-label': 'One serving is a' });
  const cg = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'optional', 'aria-label': 'Cooked weight in grams' });
  const prev = h('div', { class: 'small' }); const err = h('p', { class: 'err' });
  const input = () => ({ name: nm.value || 'Recipe', ingredients: ing.value.replace(/\n/g, ', '), servings: sv.value.trim(), servingName: sn.value, cookedG: cg.value.trim() || null });
  const show = () => {
    if (!ing.value.trim()) { prev.replaceChildren(); err.textContent = ''; return; }
    try {
      const r = N.recipeToFood({ ...input(), custom: v.meals?.foods || [] }); err.textContent = '';
      prev.replaceChildren(h('b', { text: `Each ${r.food.serving}: ${Math.round(r.perServing.kcal)} kcal · ${r.perServing.protein} g protein · ${r.perServing.fibre} g fibre` }),
        h('div', { class: 'muted tiny', text: r.items.map((i) => `${i.name} ${i.grams ? `${i.grams} g` : `× ${i.count}`}`).join(' · ') }));
    } catch (e) { prev.replaceChildren(); err.textContent = e.message; }
  };
  [ing, sv, sn, cg].forEach((el) => el.addEventListener('input', show));
  const save = async () => { try { const r = await api('food.recipe', { ...input(), name: nm.value }); close(); toast(`${r.food.name} saved`); render(true); } catch (e) { err.textContent = e.message; } };
  const lbl = (t, el) => h('label', { class: 'lbl' }, h('span', { class: 'muted small', text: t }), el);
  put(body, h('p', { class: 'muted tiny', text: 'Dal, rice and flour dry; meat and vegetables raw. Say “cooked” only for something already cooked.' }), lbl('Name', nm), lbl('Ingredients', ing),
    h('div', { class: 'row two' }, lbl('Makes (servings)', sv), lbl('One serving is a', sn)), lbl('Cooked weight of the pot, g (optional)', cg), prev, err,
    h('button', { class: 'btn primary', style: { width: '100%', marginTop: '8px' }, onclick: save }, 'Save recipe'));
}
