// Phone: the private ledger (money owed to one person). The PC keeps the ledger; entries added here are queued and
// added by the PC once. App helpers come in through ctx.
export const cad = (x) => { try { return new Intl.NumberFormat('en-CA', { style: 'currency', currency: x.currency, currencyDisplay: 'narrowSymbol' }).format(Number(x.fmt)); } catch { return `${x.fmt} ${x.currency}`; } };
export async function ledgerPhoneView(ctx) {
  const { h, api, go, ico, P, syncChipEl, addPill, render, toast } = ctx;
  const flip = async (e, on) => { try { await api('ledger.include', { uid: e.uid, included: on }); render(true); } catch (x) { toast(x.message); } };
  let v;
  const bar = h('div', { class: 'bar' }, h('button', { class: 'chip', 'aria-label': 'Back', onclick: () => go('loans') }, ico(P.back, 16)), h('h1', { text: 'Private ledger' }), syncChipEl());
  try { v = await api('ledger.view'); } catch (e) { return h('div', {}, bar, h('div', { class: 'card' }, h('div', { class: 'empty', text: e.message }))); }
  return h('div', {}, bar,
    h('div', { class: 'card nwhero' }, h('div', { class: 'muted small', text: v.person ? `Still owing to ${v.person}` : 'Still owing' }), h('div', { class: 'nwbig', text: cad(v.owing) }),
      h('div', { class: 'spread nwnet' }, h('span', { class: 'muted', text: 'Borrowed' }), h('b', { style: { color: '#ea580c' }, text: cad(v.borrowed) })),
      h('div', { class: 'spread' }, h('span', { class: 'muted', text: 'Paid back' }), h('b', { style: { color: '#16a34a' }, text: cad(v.paid) }))),
    v.adding.length ? h('div', { class: 'card td-card' }, h('div', { class: 'td-h', text: 'Waiting for your PC' }), v.adding.map((a) => h('div', { class: 'item' }, h('div', { class: 't', text: `${a.date} · ${a.kind === 'borrowed' ? 'Borrowed' : 'Paid back'} ${a.amount} ${a.currency}` })))) : null,
    h('div', { class: 'card' }, v.entries.length ? [h('p', { class: 'muted tiny', text: `Tick an entry to count it in the total.${v.leftOut ? ` ${v.leftOut} left out.` : ''}` }), ...v.entries.map((e) => { const on = e.included !== false; return h('div', { class: `item pl-item ${on ? '' : 'pl-out'}` },
      h('label', { class: 'pl-check' }, h('input', { type: 'checkbox', checked: on, 'aria-label': `Include the ${e.date} entry in the total`, onchange: (ev) => flip(e, ev.target.checked) })),
      h('div', { style: { minWidth: 0, flex: 1 } }, h('div', { class: 't', text: e.kind === 'borrowed' ? 'Borrowed' : 'Paid back' }),
        h('div', { class: 'muted tiny', text: [e.date, e.currency !== 'CAD' ? `${e.amount.fmt} ${e.currency}` : null, e.note, e.waiting ? 'waiting for your PC' : null].filter(Boolean).join(' · ') })),
      h('div', { style: { textAlign: 'right' } }, h('b', { class: 'pl-amt', style: { color: e.kind === 'borrowed' ? '#ea580c' : '#16a34a' }, text: `${e.kind === 'borrowed' ? '+' : '−'}${cad(e.cad)}` }), h('div', { class: 'muted tiny', text: on ? `owing ${cad(e.owing)}` : 'not counted' }))); })]
      : h('div', { class: 'empty', text: 'Nothing yet. Tap + Add.' })),
    h('p', { class: 'muted tiny', style: { textAlign: 'center' }, text: 'Private: not counted in loans or net worth. Edit entries on your PC.' }),
    addPill(() => ledgerAddSheet(ctx)));
}
function ledgerAddSheet(ctx) {
  const { h, api, sheet, put, soundAdd, toast, render } = ctx;
  const { body, close } = sheet('Add');
  let kind = 'paid'; let currency = 'CAD'; let dir = 'units_per_cad';
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const date = h('input', { type: 'date', value: today, 'aria-label': 'Date' });
  const amount = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'Amount', 'aria-label': 'Amount' });
  const rate = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'Agreed rate', 'aria-label': 'Agreed rate' });
  const note = h('input', { type: 'text', placeholder: 'Note (optional)', 'aria-label': 'Note' });
  const kinds = h('div', { class: 'chips' }); const curs = h('div', { class: 'chips' }); const rateBox = h('div'); const err = h('p', { class: 'err' });
  const lbl = (t, el) => h('label', { class: 'lbl' }, h('span', { class: 'muted small', text: t }), el);
  const draw = () => {
    kinds.replaceChildren(...[['borrowed', 'Borrowed'], ['paid', 'Paid back']].map(([k, l]) => h('button', { class: `chipbtn ${k === kind ? 'on' : ''}`, onclick: () => { kind = k; draw(); } }, l)));
    curs.replaceChildren(...['CAD', 'INR', 'USD'].map((c) => h('button', { class: `chipbtn ${c === currency ? 'on' : ''}`, onclick: () => { currency = c; draw(); } }, c)));
    rateBox.replaceChildren(...(currency === 'CAD' ? [] : [h('div', { class: 'chips' }, [['units_per_cad', `1 CAD = … ${currency}`], ['cad_per_unit', `1 ${currency} = … CAD`]].map(([k, l]) => h('button', { class: `chipbtn ${k === dir ? 'on' : ''}`, onclick: () => { dir = k; draw(); } }, l))), lbl('Agreed rate', rate)]));
  };
  draw();
  const save = async () => {
    try { await api('ledger.add', { kind, date: date.value, currency, amount: amount.value, rate: rate.value, rateDir: dir, note: note.value }); soundAdd(); close(); toast('Added — your PC will add it'); render(true); } catch (e) { err.textContent = e.message; }
  };
  put(body, kinds, lbl('Date', date), curs, lbl('Amount', amount), rateBox, lbl('Note', note), err, h('button', { class: 'btn primary', style: { width: '100%', marginTop: '8px' }, onclick: save }, 'Save'));
}

