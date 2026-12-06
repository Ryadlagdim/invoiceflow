(function () {
  'use strict';
  var h = C.h, KEY = 'invoiceflow.v1', today = C.iso(new Date()), $ = Core;
  var state = C.load(KEY, function () { return $.seed(today); });
  var ui = { view: 'dashboard', f: { q: '', status: 'all' } };
  var viewEl = document.getElementById('view'), dlg = document.getElementById('dlg');
  function persist() { if (!C.save(KEY, state)) C.toast('Could not save (storage blocked).', 'bad'); }
  var money = function (c) { return C.money(c / 100); };
  function client(id) { return state.clients.filter(function (c) { return c.id === id; })[0]; }
  function inv(id) { return state.invoices.filter(function (c) { return c.id === id; })[0]; }
  function badge(i) { var s = $.status(i, today); return h('span', { class: 'badge ' + s, text: s }); }
  function nav() {
    var n = C.clear(document.getElementById('nav'));
    [['dashboard', 'Dashboard'], ['invoices', 'Invoices'], ['clients', 'Clients'], ['data', 'Data']].forEach(function (v) { n.appendChild(h('button', { text: v[1], 'aria-current': ui.view === v[0] ? 'page' : null, onclick: function () { ui.view = v[0]; render(); } })); });
  }
  function dashboard() {
    var d = $.dashboard(state.invoices, today), months = Object.keys(d.byMonth).sort().slice(-6), max = Math.max.apply(null, months.map(function (m) { return d.byMonth[m]; }).concat([1]));
    viewEl.appendChild(h('div', { class: 'grid' },
      h('div', { class: 'panel' }, h('h2', { text: 'Outstanding' }), h('div', { class: 'kpi', text: money(d.outstanding) })),
      h('div', { class: 'panel' }, h('h2', { text: 'Overdue' }), h('div', { class: 'kpi' + (d.overdue ? ' bad' : ''), text: money(d.overdue) })),
      h('div', { class: 'panel' }, h('h2', { text: 'Collected' }), h('div', { class: 'kpi', text: money(d.collected) }))));
    viewEl.appendChild(h('div', { class: 'panel' }, h('h2', { text: 'Payments received per month' }),
      months.length ? h('div', { class: 'chart', role: 'img', 'aria-label': 'Bar chart of payments per month' }, months.map(function (m) { return h('div', { class: 'col' }, h('span', { text: money(d.byMonth[m]) }), h('div', { class: 'b', style: 'height:' + Math.max(2, d.byMonth[m] / max * 100) + '%' }), h('span', { text: m })); })) : h('div', { class: 'empty', text: 'No payments yet' })));
    var a = d.aging;
    viewEl.appendChild(h('div', { class: 'panel' }, h('h2', { text: 'Receivables ageing' }), h('div', { class: 'aging' },
      [['Not due', a.current], ['1 to 30 days late', a.d30], ['31 to 60 days late', a.d60], ['60+ days late', a.d90]].map(function (x) { return h('div', {}, h('small', { text: x[0] }), h('b', { text: money(x[1]) })); }))));
  }
  function invoices() {
    var f = ui.f, wrap = h('div', { class: 'tablewrap' });
    viewEl.appendChild(h('div', { class: 'bar' },
      h('input', { type: 'search', placeholder: 'Search number or client', 'aria-label': 'Search invoices', value: f.q, oninput: function (e) { f.q = e.target.value; draw(); } }),
      h('select', { 'aria-label': 'Filter by status', onchange: function (e) { f.status = e.target.value; draw(); } }, ['all', 'draft', 'sent', 'partial', 'overdue', 'paid', 'void'].map(function (s) { return h('option', { value: s, text: s === 'all' ? 'All statuses' : s, selected: f.status === s }); }))));
    viewEl.appendChild(h('div', { class: 'panel' }, wrap));
    function draw() {
      C.clear(wrap); var list = $.filterInvoices(state.invoices, state.clients, f, today).sort(function (a, b) { return a.number < b.number ? 1 : -1; });
      if (!list.length) { wrap.appendChild(h('div', { class: 'empty', text: 'No invoices match.' })); return; }
      wrap.appendChild(h('table', {}, h('thead', {}, h('tr', {}, ['Number', 'Client', 'Due', 'Status', 'Total', 'Balance'].map(function (x, i) { return h('th', { class: i > 3 ? 'num' : '', text: x }); }))),
        h('tbody', {}, list.map(function (i) { var t = $.totals(i), c = client(i.clientId);
          return h('tr', {}, h('td', {}, h('button', { class: 'linkbtn', text: i.number, onclick: function () { openView(i.id); } })), h('td', { text: c ? c.name : '—' }), h('td', { text: i.due }), h('td', {}, badge(i)), h('td', { class: 'num', text: money(t.total) }), h('td', { class: 'num', text: money(t.balance) })); }))));
    }
    draw();
  }
  function clients() {
    viewEl.appendChild(h('div', { class: 'bar' }, h('button', { class: 'btn primary', text: '+ New client', onclick: function () { openClient(null); } })));
    viewEl.appendChild(h('div', { class: 'panel tablewrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['Name', 'Email', 'Billed', 'Open balance', ''].map(function (x, i) { return h('th', { class: i === 2 || i === 3 ? 'num' : '', text: x }); }))),
      h('tbody', {}, state.clients.map(function (c) {
        var billed = 0, bal = 0; state.invoices.forEach(function (i) { if (i.clientId === c.id && $.status(i, today) !== 'draft' && i.status !== 'void') { var t = $.totals(i); billed += t.total; bal += t.balance; } });
        return h('tr', {}, h('td', { text: c.name }), h('td', { text: c.email }), h('td', { class: 'num', text: money(billed) }), h('td', { class: 'num', text: money(bal) }), h('td', {}, h('button', { class: 'btn sm', text: 'Edit', onclick: function () { openClient(c.id); } })));
      })))));
  }
  function data() {
    var file = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'Restore backup', onchange: function (e) { var f = e.target.files[0]; if (!f) return; var r = new FileReader(); r.onload = function () { try { state = $.importBackup(String(r.result)); persist(); render(); C.toast('Backup restored'); } catch (x) { C.toast(x.message, 'bad'); } }; r.readAsText(f); } });
    viewEl.appendChild(h('div', { class: 'panel' }, h('h2', { text: 'Export and backup' }), h('div', { class: 'bar' },
      h('button', { class: 'btn', text: 'Export invoices CSV', onclick: function () { C.download('invoices.csv', C.toCSV($.toRows(state.invoices, state.clients, today)), 'text/csv'); } }),
      h('button', { class: 'btn', text: 'Download JSON backup', onclick: function () { C.download('invoiceflow-backup.json', JSON.stringify(state, null, 2), 'application/json'); } })),
      h('label', { text: 'Restore from JSON backup' }), file,
      h('div', { class: 'bar', style: 'margin-top:16px' }, h('button', { class: 'btn danger', text: 'Reset demo data', onclick: function () { if (confirm('Replace all data with the demo set?')) { state = $.seed(today); persist(); render(); } } }))));
  }
  function field(label, node) { return h('div', { class: 'field' }, h('label', { text: label }), node, h('div', { class: 'err' })); }
  function setErrs(root, errs) { root.querySelectorAll('.err').forEach(function (n) { n.textContent = ''; }); Object.keys(errs).forEach(function (k) { var n = root.querySelector('[data-err=' + k + ']'); if (n) n.textContent = errs[k]; }); }
  function errSlot(k) { return h('div', { class: 'err', dataset: { err: k } }); }
  function openClient(id) {
    var c = id ? client(id) : { id: C.uid('c'), name: '', email: '', address: '' }, isNew = !id;
    var n = h('input', { value: c.name, 'aria-label': 'Client name' }), e = h('input', { type: 'email', value: c.email, 'aria-label': 'Client email' }), a = h('textarea', { 'aria-label': 'Address' }); a.value = c.address || '';
    var form = h('form', { novalidate: true }, h('div', { class: 'dlg' }, h('h2', { text: isNew ? 'New client' : 'Edit client' }),
      h('label', { text: 'Name' }), n, errSlot('name'), h('label', { text: 'Email' }), e, errSlot('email'), h('label', { text: 'Address' }), a,
      h('div', { class: 'actions' },
        !isNew && h('button', { type: 'button', class: 'btn danger', text: 'Delete', onclick: function () { if (state.invoices.some(function (i) { return i.clientId === c.id; })) { C.toast('This client has invoices. Delete or void them first.', 'bad'); return; } state.clients = state.clients.filter(function (x) { return x.id !== c.id; }); persist(); dlg.close(); render(); } }),
        h('button', { type: 'button', class: 'btn', text: 'Cancel', onclick: function () { dlg.close(); } }), h('button', { type: 'submit', class: 'btn primary', text: 'Save' }))));
    form.addEventListener('submit', function (ev) { ev.preventDefault(); var v = { id: c.id, name: n.value.trim(), email: e.value.trim(), address: a.value.trim() }, r = $.validateClient(v, state.clients); setErrs(form, r.errors); if (!r.ok) return; if (isNew) state.clients.push(v); else Object.assign(c, v); persist(); dlg.close(); render(); C.toast('Client saved'); });
    C.clear(dlg).appendChild(form); dlg.showModal(); n.focus();
  }
  function openEditor(id) {
    var src = id ? inv(id) : null, isNew = !src;
    var d = src ? JSON.parse(JSON.stringify(src)) : { id: C.uid('i'), number: $.nextNumber(state.invoices, new Date().getFullYear()), clientId: state.clients[0] ? state.clients[0].id : '', issued: today, due: C.iso(C.addDays(new Date(), 30)), items: [{ desc: '', qty: 1, price: '' }], taxRate: 20, discount: 0, payments: [], status: 'draft', notes: '' };
    var cl = h('select', { 'aria-label': 'Client' }, [h('option', { value: '', text: 'Select client' })].concat(state.clients.map(function (c) { return h('option', { value: c.id, text: c.name, selected: c.id === d.clientId }); })));
    var iss = h('input', { type: 'date', value: d.issued, 'aria-label': 'Issue date' }), due = h('input', { type: 'date', value: d.due, 'aria-label': 'Due date' });
    var tax = h('input', { type: 'number', min: 0, max: 100, step: '0.1', value: d.taxRate, 'aria-label': 'Tax rate percent' }), dis = h('input', { type: 'number', min: 0, max: 100, step: '0.1', value: d.discount, 'aria-label': 'Discount percent' });
    var notes = h('textarea', { 'aria-label': 'Notes' }); notes.value = d.notes || '';
    var itemsBox = h('div'), sumBox = h('div', { class: 'sum' });
    function sync() { d.taxRate = tax.value; d.discount = dis.value; var t = $.totals(Object.assign({}, d, { items: d.items.map(function (i) { return { qty: Number(i.qty) || 0, price: Number(i.price) || 0 }; }) })); C.clear(sumBox); [['Subtotal', t.subtotal], ['Discount', -t.discount], ['Tax', t.tax]].forEach(function (r) { sumBox.appendChild(h('div', {}, h('span', { text: r[0] }), h('span', { text: money(r[1]) }))); }); sumBox.appendChild(h('div', { class: 'tot' }, h('span', { text: 'Total' }), h('span', { id: 'edTotal', text: money(t.total) }))); }
    function drawItems() {
      C.clear(itemsBox);
      d.items.forEach(function (it, idx) {
        itemsBox.appendChild(h('div', { class: 'li' },
          h('input', { placeholder: 'Description', value: it.desc, 'aria-label': 'Line ' + (idx + 1) + ' description', oninput: function (e) { it.desc = e.target.value; } }),
          h('input', { type: 'number', min: 0, step: 'any', value: it.qty, 'aria-label': 'Line ' + (idx + 1) + ' quantity', oninput: function (e) { it.qty = e.target.value; sync(); } }),
          h('input', { type: 'number', min: 0, step: '0.01', value: it.price, placeholder: 'Price', 'aria-label': 'Line ' + (idx + 1) + ' price', oninput: function (e) { it.price = e.target.value; sync(); } }),
          h('button', { type: 'button', class: 'btn x', text: '×', 'aria-label': 'Remove line ' + (idx + 1), onclick: function () { d.items.splice(idx, 1); drawItems(); sync(); } })));
      });
    }
    drawItems(); tax.addEventListener('input', sync); dis.addEventListener('input', sync); sync();
    var form = h('form', { novalidate: true }, h('div', { class: 'dlg' }, h('h2', { text: (isNew ? 'New invoice ' : 'Edit ') + d.number }),
      h('div', { class: 'row3' }, h('div', {}, h('label', { text: 'Client' }), cl, errSlot('clientId')), h('div', {}, h('label', { text: 'Issued' }), iss, errSlot('issued')), h('div', {}, h('label', { text: 'Due' }), due, errSlot('due'))),
      h('label', { text: 'Line items (description, qty, unit price)' }), itemsBox, errSlot('items'),
      h('button', { type: 'button', class: 'btn sm', text: '+ Add line', onclick: function () { d.items.push({ desc: '', qty: 1, price: '' }); drawItems(); } }),
      h('div', { class: 'row2' }, h('div', {}, h('label', { text: 'Tax %' }), tax, errSlot('taxRate')), h('div', {}, h('label', { text: 'Discount %' }), dis, errSlot('discount'))),
      h('label', { text: 'Notes' }), notes, sumBox,
      h('div', { class: 'actions' },
        !isNew && h('button', { type: 'button', class: 'btn danger', text: 'Delete', onclick: function () { if (confirm('Delete ' + d.number + '?')) { state.invoices = state.invoices.filter(function (x) { return x.id !== d.id; }); persist(); dlg.close(); render(); C.toast('Deleted'); } } }),
        h('button', { type: 'button', class: 'btn', text: 'Cancel', onclick: function () { dlg.close(); } }),
        h('button', { type: 'submit', class: 'btn primary', text: 'Save invoice' }))));
    form.addEventListener('submit', function (ev) {
      ev.preventDefault(); d.clientId = cl.value; d.issued = iss.value; d.due = due.value; d.taxRate = tax.value; d.discount = dis.value; d.notes = notes.value;
      var r = $.validateInvoice(d); setErrs(form, r.errors); if (!r.ok) return;
      d.items = d.items.map(function (i) { return { desc: String(i.desc).trim(), qty: Number(i.qty), price: Number(i.price) }; }); d.taxRate = Number(d.taxRate); d.discount = Number(d.discount);
      if (isNew) state.invoices.push(d); else Object.assign(src, d);
      persist(); dlg.close(); render(); C.toast('Invoice saved');
    });
    C.clear(dlg).appendChild(form); dlg.showModal(); cl.focus();
  }
  function qrSvg(text) {
    var q = qrcode(0, 'M'); q.addData(text); q.make(); var n = q.getModuleCount(), NS = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 ' + (n + 8) + ' ' + (n + 8)); s.setAttribute('class', 'qr'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Payment QR code');
    var bg = document.createElementNS(NS, 'rect'); bg.setAttribute('width', n + 8); bg.setAttribute('height', n + 8); bg.setAttribute('fill', '#fff'); s.appendChild(bg);
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) { var m = document.createElementNS(NS, 'rect'); m.setAttribute('x', c + 4); m.setAttribute('y', r + 4); m.setAttribute('width', 1.02); m.setAttribute('height', 1.02); m.setAttribute('fill', '#000'); s.appendChild(m); }
    return s;
  }
  function openView(id) {
    var i = inv(id), c = client(i.clientId), t = $.totals(i), st = $.status(i, today);
    var amt = h('input', { type: 'number', min: 0, step: '0.01', value: (t.balance / 100).toFixed(2), 'aria-label': 'Payment amount' });
    var rows = h('tbody', {}, i.items.map(function (it) { return h('tr', {}, h('td', { text: it.desc }), h('td', { class: 'num', text: String(it.qty) }), h('td', { class: 'num', text: C.money(it.price) }), h('td', { class: 'num', text: money($.lineTotal(it)) })); }));
    var body = h('div', { class: 'dlg' },
      h('div', { class: 'sheet' },
        h('div', { class: 'head' }, h('div', {}, h('h2', { text: 'Invoice ' + i.number }), h('div', {}, badge(i)), h('p', { text: 'Issued ' + i.issued + ' · Due ' + i.due })), c ? h('div', {}, h('b', { text: c.name }), h('div', { text: c.email }), h('div', { text: c.address })) : null),
        h('div', { class: 'tablewrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['Description', 'Qty', 'Price', 'Amount'].map(function (x, k) { return h('th', { class: k ? 'num' : '', text: x }); }))), rows)),
        h('div', { class: 'sum' }, h('div', {}, h('span', { text: 'Subtotal' }), h('span', { text: money(t.subtotal) })), t.discount ? h('div', {}, h('span', { text: 'Discount (' + i.discount + '%)' }), h('span', { text: '-' + money(t.discount) })) : null, h('div', {}, h('span', { text: 'Tax (' + i.taxRate + '%)' }), h('span', { text: money(t.tax) })), h('div', { class: 'tot' }, h('span', { text: 'Total' }), h('span', { text: money(t.total) })), h('div', {}, h('span', { text: 'Paid' }), h('span', { text: money(t.paid) })), h('div', { class: 'tot' }, h('span', { text: 'Balance due' }), h('span', { id: 'balDue', text: money(t.balance) }))),
        i.notes ? h('p', { text: i.notes }) : null,
        t.balance > 0 ? h('div', { style: 'display:flex;gap:12px;align-items:center' }, qrSvg($.paymentPayload(i, c)), h('small', { text: 'Scan to read the payment reference: ' + $.paymentPayload(i, c) })) : null),
      i.payments.length ? h('div', { class: 'noprint' }, h('h3', { text: 'Payments' }), i.payments.map(function (p) { return h('div', { text: p.date + ' · ' + C.money(p.amount) }); })) : null,
      st !== 'draft' && st !== 'void' && t.balance > 0 ? h('div', { class: 'noprint' }, h('label', { text: 'Record a payment' }), h('div', { class: 'bar' }, amt, h('button', { class: 'btn primary', id: 'payBtn', text: 'Add payment', onclick: function () { try { $.addPayment(i, amt.value, today); persist(); render(); openView(id); C.toast('Payment recorded'); } catch (x) { C.toast(x.message, 'bad'); } } }))) : null,
      h('div', { class: 'actions noprint' },
        st === 'draft' ? h('button', { class: 'btn', text: 'Mark as sent', onclick: function () { i.status = 'sent'; persist(); render(); openView(id); } }) : null,
        st !== 'void' && st !== 'paid' ? h('button', { class: 'btn danger', text: 'Void', onclick: function () { if (confirm('Void ' + i.number + '?')) { i.status = 'void'; persist(); render(); openView(id); } } }) : null,
        h('button', { class: 'btn', text: 'Edit', onclick: function () { openEditor(id); } }), h('button', { class: 'btn', text: 'Print', onclick: function () { window.print(); } }), h('button', { class: 'btn', text: 'Close', onclick: function () { dlg.close(); } })));
    C.clear(dlg).appendChild(body); if (!dlg.open) dlg.showModal();
  }
  function render() { nav(); C.clear(viewEl); ({ dashboard: dashboard, invoices: invoices, clients: clients, data: data })[ui.view](); }
  document.getElementById('newBtn').addEventListener('click', function () { if (!state.clients.length) { C.toast('Add a client first.', 'bad'); ui.view = 'clients'; render(); return; } openEditor(null); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  render();
})();
