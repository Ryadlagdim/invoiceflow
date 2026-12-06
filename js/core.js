/* InvoiceFlow core: money in integer cents, pure logic. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function cents(x) { return Math.round(Number(x) * 100); }
  function lineTotal(it) { return Math.round(Number(it.qty) * cents(it.price)); }
  function totals(inv) {
    var sub = 0; (inv.items || []).forEach(function (it) { sub += lineTotal(it); });
    var disc = Math.round(sub * (Number(inv.discount) || 0) / 100);
    var net = sub - disc;
    var tax = Math.round(net * (Number(inv.taxRate) || 0) / 100);
    var total = net + tax, paid = 0;
    (inv.payments || []).forEach(function (p) { paid += cents(p.amount); });
    return { subtotal: sub, discount: disc, tax: tax, total: total, paid: paid, balance: total - paid };
  }
  /* effective status: draft stays draft; paid when balance <= 0; overdue when past due; else sent/partial */
  function status(inv, todayISO) {
    if (inv.status === 'draft') return 'draft';
    if (inv.status === 'void') return 'void';
    var t = totals(inv);
    if (t.total > 0 && t.balance <= 0) return 'paid';
    if (inv.due < todayISO) return 'overdue';
    return t.paid > 0 ? 'partial' : 'sent';
  }
  function validateInvoice(inv) {
    var e = {};
    if (!inv.clientId) e.clientId = 'Choose a client.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(inv.issued || '')) e.issued = 'Issue date required.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(inv.due || '')) e.due = 'Due date required.';
    else if (inv.issued && inv.due < inv.issued) e.due = 'Due date cannot be before the issue date.';
    var items = inv.items || [];
    if (!items.length) e.items = 'Add at least one line item.';
    else items.forEach(function (it) {
      if (!String(it.desc || '').trim()) e.items = 'Every line needs a description.';
      else if (!(Number(it.qty) > 0)) e.items = 'Quantity must be greater than 0.';
      else if (!(Number(it.price) >= 0) || it.price === '') e.items = 'Price must be 0 or more.';
    });
    var tr = Number(inv.taxRate), d = Number(inv.discount);
    if (!(tr >= 0 && tr <= 100)) e.taxRate = 'Tax must be 0 to 100.';
    if (!(d >= 0 && d <= 100)) e.discount = 'Discount must be 0 to 100.';
    return { ok: Object.keys(e).length === 0, errors: e };
  }
  function validateClient(c, existing) {
    var e = {};
    if (String(c.name || '').trim().length < 2) e.name = 'Name needs at least 2 characters.';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(c.email || '').trim())) e.email = 'Enter a valid email.';
    (existing || []).forEach(function (x) { if (x.id !== c.id && x.email.toLowerCase() === String(c.email).trim().toLowerCase()) e.email = 'A client with this email exists.'; });
    return { ok: Object.keys(e).length === 0, errors: e };
  }
  function addPayment(inv, amount, dateISO) {
    var a = Number(amount), t = totals(inv);
    if (!(a > 0)) throw new Error('Payment must be greater than 0.');
    if (cents(a) > t.balance) throw new Error('Payment is more than the balance due.');
    inv.payments = (inv.payments || []).concat([{ amount: a, date: dateISO }]);
    if (inv.status === 'draft') inv.status = 'sent';
    return inv;
  }
  function nextNumber(list, year) {
    var max = 0, pre = 'INV-' + year + '-';
    list.forEach(function (i) { if (i.number.indexOf(pre) === 0) max = Math.max(max, parseInt(i.number.slice(pre.length), 10) || 0); });
    return pre + String(max + 1).padStart(3, '0');
  }
  function dashboard(list, todayISO) {
    var d = { outstanding: 0, overdue: 0, collected: 0, byMonth: {}, aging: { current: 0, d30: 0, d60: 0, d90: 0 } };
    var today = new Date(todayISO + 'T00:00:00Z').getTime();
    list.forEach(function (inv) {
      var s = status(inv, todayISO), t = totals(inv);
      if (s === 'draft' || s === 'void') return;
      d.collected += t.paid;
      (inv.payments || []).forEach(function (p) { var m = p.date.slice(0, 7); d.byMonth[m] = (d.byMonth[m] || 0) + cents(p.amount); });
      if (t.balance > 0) {
        d.outstanding += t.balance;
        if (s === 'overdue') {
          d.overdue += t.balance;
          var days = Math.floor((today - new Date(inv.due + 'T00:00:00Z').getTime()) / 86400000);
          d.aging[days > 60 ? 'd90' : days > 30 ? 'd60' : 'd30'] += t.balance;
        } else d.aging.current += t.balance;
      }
    });
    return d;
  }
  function filterInvoices(list, clients, f, todayISO) {
    var q = String(f.q || '').toLowerCase();
    return list.filter(function (i) {
      var c = clients.filter(function (x) { return x.id === i.clientId; })[0];
      if (f.status && f.status !== 'all' && status(i, todayISO) !== f.status) return false;
      return !q || (i.number + ' ' + (c ? c.name : '')).toLowerCase().indexOf(q) >= 0;
    });
  }
  function paymentPayload(inv, c) { var t = totals(inv); return 'PAY|' + inv.number + '|' + (t.balance / 100).toFixed(2) + '|' + (c ? c.name : ''); }
  function toRows(list, clients, todayISO) {
    return [['number', 'client', 'issued', 'due', 'status', 'subtotal', 'discount', 'tax', 'total', 'paid', 'balance']].concat(list.map(function (i) {
      var c = clients.filter(function (x) { return x.id === i.clientId; })[0], t = totals(i), f = function (n) { return (n / 100).toFixed(2); };
      return [i.number, c ? c.name : '', i.issued, i.due, status(i, todayISO), f(t.subtotal), f(t.discount), f(t.tax), f(t.total), f(t.paid), f(t.balance)];
    }));
  }
  function seed(todayISO) {
    var t = new Date(todayISO + 'T00:00:00Z'), d = function (n) { return new Date(t.getTime() + n * 86400000).toISOString().slice(0, 10); };
    var clients = [
      { id: 'c1', name: 'Atlas Logistics', email: 'billing@atlas.example', address: '12 Harbour Rd, Casablanca' },
      { id: 'c2', name: 'Nimbus Studio', email: 'accounts@nimbus.example', address: '4 Rue Hassan II, Rabat' },
      { id: 'c3', name: 'Zellige Foods', email: 'pay@zellige.example', address: '88 Av. Mohammed V, Tangier' }];
    var inv = function (n, c, iss, due, items, extra) { return Object.assign({ id: 'i' + n, number: 'INV-2026-' + String(n).padStart(3, '0'), clientId: c, issued: d(iss), due: d(due), items: items, taxRate: 20, discount: 0, payments: [], status: 'sent', notes: 'Thank you for your business.' }, extra || {}); };
    return { clients: clients, invoices: [
      inv(1, 'c1', -75, -45, [{ desc: 'Route optimisation audit', qty: 1, price: 2400 }], {}),
      inv(2, 'c2', -40, -10, [{ desc: 'Brand identity design', qty: 1, price: 3200 }, { desc: 'Icon set', qty: 24, price: 35 }], { payments: [{ amount: 2000, date: d(-30) }] }),
      inv(3, 'c3', -20, 10, [{ desc: 'Menu photography (hours)', qty: 6, price: 120 }], { discount: 10 }),
      inv(4, 'c1', -12, 18, [{ desc: 'Monthly support retainer', qty: 1, price: 900 }], { payments: [{ amount: 1080, date: d(-5) }] }),
      inv(5, 'c2', -3, 27, [{ desc: 'Landing page build', qty: 1, price: 1500 }], {}),
      inv(6, 'c3', 0, 30, [{ desc: 'Draft: packaging concept', qty: 2, price: 400 }], { status: 'draft' })] };
  }
  function importBackup(json) {
    var d; try { d = JSON.parse(json); } catch (e) { throw new Error('File is not valid JSON.'); }
    if (!d || !Array.isArray(d.clients) || !Array.isArray(d.invoices)) throw new Error('Backup must contain clients and invoices.');
    d.clients.forEach(function (c, i) { if (typeof c.id !== 'string' || !validateClient(c).ok) throw new Error('Client ' + (i + 1) + ' is invalid.'); });
    d.invoices.forEach(function (v, i) { if (typeof v.id !== 'string' || typeof v.number !== 'string' || !validateInvoice(v).ok) throw new Error('Invoice ' + (i + 1) + ' is invalid.'); v.payments = Array.isArray(v.payments) ? v.payments : []; });
    return d;
  }
  return { cents: cents, lineTotal: lineTotal, totals: totals, status: status, validateInvoice: validateInvoice, validateClient: validateClient, addPayment: addPayment, nextNumber: nextNumber, dashboard: dashboard, filterInvoices: filterInvoices, paymentPayload: paymentPayload, toRows: toRows, seed: seed, importBackup: importBackup };
});
