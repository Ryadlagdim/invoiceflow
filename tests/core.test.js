const test = require('node:test'); const assert = require('node:assert'); const K = require('../js/core.js');
const TODAY = '2026-12-06';
const inv = (o) => Object.assign({ items: [{ desc: 'x', qty: 2, price: 10.1 }], taxRate: 20, discount: 0, payments: [], status: 'sent', issued: '2026-12-01', due: '2026-12-31', clientId: 'c1' }, o);
test('totals use integer cents without float drift', () => {
  const t = K.totals(inv({ items: [{ desc: 'a', qty: 3, price: 0.1 }, { desc: 'b', qty: 1, price: 0.2 }] , taxRate: 0 }));
  assert.strictEqual(t.total, 50);
});
test('discount applies before tax', () => {
  const t = K.totals(inv({ items: [{ desc: 'a', qty: 1, price: 1000 }], discount: 10, taxRate: 20 }));
  assert.deepStrictEqual([t.subtotal, t.discount, t.tax, t.total], [100000, 10000, 18000, 108000]);
});
test('payments reduce balance; overpay rejected', () => {
  const i = inv({ items: [{ desc: 'a', qty: 1, price: 100 }], taxRate: 0 });
  K.addPayment(i, 40, TODAY); assert.strictEqual(K.totals(i).balance, 6000);
  assert.throws(() => K.addPayment(i, 61, TODAY), /more than the balance/);
  assert.throws(() => K.addPayment(i, 0, TODAY), /greater than 0/);
  K.addPayment(i, 60, TODAY); assert.strictEqual(K.status(i, TODAY), 'paid');
});
test('status: draft, sent, partial, overdue, paid, void', () => {
  assert.strictEqual(K.status(inv({ status: 'draft', due: '2020-01-01' }), TODAY), 'draft');
  assert.strictEqual(K.status(inv(), TODAY), 'sent');
  assert.strictEqual(K.status(inv({ payments: [{ amount: 5, date: TODAY }] }), TODAY), 'partial');
  assert.strictEqual(K.status(inv({ due: '2026-12-05' }), TODAY), 'overdue');
  assert.strictEqual(K.status(inv({ due: '2026-12-06' }), TODAY), 'sent');
  assert.strictEqual(K.status(inv({ status: 'void' }), TODAY), 'void');
});
test('invoice validation', () => {
  assert.ok(K.validateInvoice(inv()).ok);
  const r = K.validateInvoice(inv({ clientId: '', due: '2026-11-01', items: [], taxRate: 120 }));
  assert.deepStrictEqual(Object.keys(r.errors).sort(), ['clientId', 'due', 'items', 'taxRate']);
  assert.ok(K.validateInvoice(inv({ items: [{ desc: '', qty: 1, price: 1 }] })).errors.items);
  assert.ok(K.validateInvoice(inv({ items: [{ desc: 'a', qty: 0, price: 1 }] })).errors.items);
});
test('client validation catches duplicate email', () => {
  const ex = [{ id: 'a', name: 'A', email: 'a@a.co' }];
  assert.ok(K.validateClient({ id: 'b', name: 'Bob', email: 'A@a.co' }, ex).errors.email);
  assert.ok(K.validateClient({ id: 'a', name: 'Ann', email: 'a@a.co' }, ex).ok);
});
test('invoice numbers increment per year', () => {
  assert.strictEqual(K.nextNumber([{ number: 'INV-2026-007' }, { number: 'INV-2025-099' }], 2026), 'INV-2026-008');
  assert.strictEqual(K.nextNumber([], 2027), 'INV-2027-001');
});
test('dashboard aging buckets and collected', () => {
  const s = K.seed(TODAY), d = K.dashboard(s.invoices, TODAY);
  assert.ok(d.outstanding > 0 && d.overdue > 0 && d.collected > 0);
  assert.strictEqual(d.aging.current + d.aging.d30 + d.aging.d60 + d.aging.d90, d.outstanding);
  assert.ok(d.aging.d60 > 0, 'INV-001 is 45 days overdue');
});
test('filter by status and text', () => {
  const s = K.seed(TODAY);
  assert.ok(K.filterInvoices(s.invoices, s.clients, { status: 'overdue' }, TODAY).length >= 2);
  assert.strictEqual(K.filterInvoices(s.invoices, s.clients, { q: 'nimbus' }, TODAY).length, 2);
});
test('payment payload and CSV rows', () => {
  const s = K.seed(TODAY);
  assert.match(K.paymentPayload(s.invoices[0], s.clients[0]), /^PAY\|INV-2026-001\|2880\.00\|Atlas Logistics$/);
  assert.strictEqual(K.toRows(s.invoices, s.clients, TODAY).length, 7);
});
test('backup import validation', () => {
  const s = K.seed(TODAY); assert.strictEqual(K.importBackup(JSON.stringify(s)).invoices.length, 6);
  assert.throws(() => K.importBackup('[]'), /clients and invoices/);
  assert.throws(() => K.importBackup(JSON.stringify({ clients: [{ id: 'x', name: '', email: '' }], invoices: [] })), /Client 1/);
});
