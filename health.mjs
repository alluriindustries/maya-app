// Phone: Health today — meals (type or use the keyboard microphone), nutrients against your targets, and blood
// pressure readings. The PC keeps everything; what you add here is worked out at once with the same nutrition engine
// (nutrition.js) and added by the PC once. App helpers come in through ctx.
const NE = () => globalThis.MayaNutrition;
const localDay = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const nowTime = () => new Date().toTimeString().slice(0, 5);
const fmt = (v, unit) => `${v >= 100 ? Math.round(v).toLocaleString('en-CA') : Math.round(v * 10) / 10}${unit === 'kcal' ? '' : ` ${unit}`}`;

/** Today's totals: the PC's day plus meals still waiting to sync, worked out here. */
function todayFrom(v) {
  const N = NE(); const t = localDay();
  const pc = (v.meals?.days || []).find((d) => d.date === t) || null;
  const pending = v.pendingMeals.filter((m) => m.date === t).map((m) => ({ ...m, parsed: N.parseMeal(m.text, v.meals?.foods || []) }));
  const tg = N.targets(v.meals?.profile || {});
  const totals = {}; for (const k of N.KEYS) totals[k] = 0;
  for (const s of pc?.summary || []) totals[s.key] = s.have;
  const extra = N.addUp(pending.flatMap((p) => p.parsed.items));
  for (const k of N.KEYS) totals[k] += extra[k] || 0;
  return { date: t, meals: pc?.meals || [], pending, summary: N.daySummary(totals, tg), tg };
}

export async function healthPhoneView(ctx) {
  const { h, api, go, ico, P, syncChipEl, addPill } = ctx;
  const bar = h('div', { class: 'bar' }, h('button', { class: 'chip', 'aria-label': 'Back', onclick: () => go('home') }, ico(P.back, 16)), h('h1', { text: 'Health today' }), syncChipEl());
  let v; try { v = await api('health.view'); } catch (e) { return h('div', {}, bar, h('div', { class: 'card' }, h('div', { class: 'empty', text: e.message }))); }
  if (!NE()) return h('div', {}, bar, h('div', { class: 'card' }, h('div', { class: 'empty', text: 'Close and reopen MAYA to finish updating.' })));
  const d = todayFrom(v); const S = Object.fromEntries(d.summary.map((x) => [x.key, x]));
  const prot = S.protein; const kcal = S.kcal;
  const barRow = (x) => {
    const pct = x.pct ?? 0; const over = x.kind === 'limit' && x.pct > 100;
    return h('div', { class: 'nu-row' }, h('div', { class: 'spread' }, h('span', { class: 'small', text: x.name }),
      h('span', { class: `tiny ${over ? 'bad-text' : 'muted'}`, text: x.target ? `${fmt(x.have, x.unit)} / ${fmt(x.target, x.unit)}${x.kind === 'limit' ? ' max' : ''}` : fmt(x.have, x.unit) })),
      x.target ? h('div', { class: 'nu-bar' }, h('div', { class: over ? 'over' : pct >= 100 ? 'full' : '', style: { width: `${Math.min(100, pct)}%` } })) : null);
  };
  const macros = ['kcal', 'protein', 'carbs', 'fat', 'fibre', 'sugar', 'satfat', 'sodium'].map((k) => S[k]);
  const micros = d.summary.filter((x) => !macros.includes(x));
  const low = d.summary.filter((x) => x.kind === 'goal' && x.pct !== null && x.pct < 60 && x.key !== 'kcal' && x.key !== 'protein').sort((a, b) => a.pct - b.pct).slice(0, 5);
  const lastBp = [...v.pendingBp.map((b) => ({ ...b, waiting: true })), ...(v.bp || [])][0];

  return h('div', {}, bar,
    h('div', { class: 'card nwhero' },
      h('div', { class: 'muted small', text: 'Protein today' }),
      h('div', { class: 'nwbig', text: `${Math.round(prot.have)} g` }),
      h('div', { class: 'nu-bar big' }, h('div', { class: prot.pct >= 100 ? 'full' : '', style: { width: `${Math.min(100, prot.pct || 0)}%` } })),
      h('div', { class: 'spread nwnet' }, h('b', { text: prot.left > 0 ? `${Math.round(prot.left)} g to go` : 'Target reached 🎉' }), h('span', { class: 'muted small', text: `of ${prot.target} g` })),
      h('div', { class: 'spread' }, h('span', { class: 'muted small', text: 'Calories' }), h('span', { class: 'small', text: `${Math.round(kcal.have).toLocaleString('en-CA')} / ${kcal.target.toLocaleString('en-CA')}` }))),
    low.length && (d.meals.length || d.pending.length) ? h('div', { class: 'insight' }, h('span', { text: '🥗' }), h('div', { class: 'small' }, h('div', { class: 'muted tiny', text: 'Low so far today' }), h('b', { text: low.map((x) => x.name.replace(/ \(.*\)/, '')).join(', ') }))) : null,
    h('div', { class: 'card' }, h('div', { class: 'td-h', text: 'Meals today' }),
      d.meals.length || d.pending.length ? [
        ...d.meals.map((m) => h('div', { class: 'item' }, h('div', { style: { minWidth: 0, flex: 1 } }, h('div', { class: 't', text: m.text }),
          h('div', { class: 'muted tiny', text: [m.time, `${m.kcal} kcal`, `${m.protein} g protein`, m.unknown.length ? `not found: ${m.unknown.join(', ')}` : null].filter(Boolean).join(' · ') })))),
        ...d.pending.map((m) => { const t = NE().addUp(m.parsed.items); return h('div', { class: 'item' }, h('div', { style: { minWidth: 0, flex: 1 } }, h('div', { class: 't', text: m.text }),
          h('div', { class: 'muted tiny', text: [m.time, `${Math.round(t.kcal)} kcal`, `${Math.round(t.protein * 10) / 10} g protein`, 'waiting for your PC', m.parsed.unknown.length ? `not found: ${m.parsed.unknown.join(', ')}` : null].filter(Boolean).join(' · ') }))); }),
      ] : h('div', { class: 'empty', text: 'Nothing yet. Tap + Meal and say what you had.' })),
    h('div', { class: 'card' }, h('div', { class: 'td-h', text: 'Today’s nutrients' }), macros.map(barRow),
      h('details', {}, h('summary', { class: 'small muted', text: 'Vitamins and minerals' }), micros.map(barRow))),
    h('div', { class: 'card' }, h('div', { class: 'spread' }, h('div', { class: 'td-h', text: 'Blood pressure' }), h('button', { class: 'pillbtn', onclick: () => bpSheet(ctx) }, '+ Add')),
      lastBp ? h('div', { class: 'item' }, h('div', {}, h('b', { style: { fontSize: '20px' }, text: `${lastBp.sys}/${lastBp.dia}` }), h('div', { class: 'muted tiny', text: [lastBp.date, lastBp.time, lastBp.pulse ? `pulse ${lastBp.pulse}` : null, lastBp.waiting ? 'waiting for your PC' : lastBp.level].filter(Boolean).join(' · ') })))
        : h('div', { class: 'empty', text: 'No readings yet.' }),
      (v.bp || []).slice(lastBp?.waiting ? 0 : 1, 6).map((b) => h('div', { class: 'spread tiny muted', style: { padding: '4px 0' } }, h('span', { text: `${b.date}${b.time ? ` ${b.time}` : ''}` }), h('span', { text: `${b.sys}/${b.dia}${b.pulse ? ` · ${b.pulse}` : ''}` })))),
    h('p', { class: 'muted tiny', style: { textAlign: 'center' }, text: 'Typical values from USDA food data; home-style dishes are estimates. Add your own foods on the PC (Health › Meals).' }),
    addPill(() => mealSheet(ctx, v), '+ Meal'));
}

function mealSheet(ctx, v) {
  const { h, api, sheet, put, soundAdd, toast, render } = ctx;
  const { body, close } = sheet('What did you eat?');
  const ta = h('textarea', { rows: 3, placeholder: 'e.g. 100 g quinoa with 200 g chicken, one B12 tablet', 'aria-label': 'What you ate', style: { width: '100%', fontSize: '17px' } });
  const time = h('input', { type: 'time', value: nowTime(), 'aria-label': 'Time' });
  const prev = h('div', { class: 'small' }); const err = h('p', { class: 'err' });
  const show = () => {
    const t = ta.value.trim(); if (!t) { prev.replaceChildren(); return; }
    const r = NE().parseMeal(t, v.meals?.foods || []); const tot = NE().addUp(r.items);
    prev.replaceChildren(...r.items.map((i) => h('div', { class: 'spread tiny', style: { padding: '3px 0' } }, h('span', { text: `${i.name}${i.grams ? ` · ${i.grams} g` : i.count ? ` × ${i.count}` : ''}` }), h('span', { class: 'muted', text: `${Math.round(i.nutrients.protein || 0)} g protein` }))),
      ...r.unknown.map((u) => h('div', { class: 'tiny bad-text', text: `Not found: “${u}” — add it as your own food on the PC` })),
      ...(r.items.length ? [h('div', { class: 'spread small', style: { marginTop: '6px' } }, h('b', { text: `${Math.round(tot.kcal)} kcal` }), h('b', { text: `${Math.round(tot.protein)} g protein` }))] : []));
  };
  ta.addEventListener('input', show);
  const save = async () => { try { await api('meal.add', { text: ta.value, time: time.value }); soundAdd(); close(); toast('Meal added'); render(true); } catch (e) { err.textContent = e.message; } };
  put(body, h('p', { class: 'muted tiny', text: 'Tip: tap the microphone on the keyboard and just say it.' }), ta, h('label', { class: 'lbl' }, h('span', { class: 'muted small', text: 'Time' }), time), prev, err,
    h('button', { class: 'btn primary', style: { width: '100%', marginTop: '8px' }, onclick: save }, 'Add meal'));
  setTimeout(() => ta.focus(), 250);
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
