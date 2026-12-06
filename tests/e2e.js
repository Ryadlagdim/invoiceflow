// Browser flow test. usage: node tests/e2e.js URL [screenshotDir]
const puppeteer = require('puppeteer-core'); const assert = require('assert');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const url = process.argv[2] || 'http://localhost:8102/', shots = process.argv[3];
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 900 });
  const errs = []; p.on('console', m => { if (['error', 'warning'].includes(m.type())) errs.push(m.text()); }); p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => d.accept());
  const nav = t => p.evaluate(t => [...document.querySelectorAll('nav button')].find(b => b.textContent === t).click(), t).then(() => sleep(150));
  const btn = t => p.evaluate(t => [...document.querySelectorAll('dialog button')].find(b => b.textContent === t).click(), t).then(() => sleep(150));
  await p.goto(url, { waitUntil: 'networkidle0' });
  if (shots) await p.screenshot({ path: shots + '/dashboard.png' });
  assert.ok((await p.$eval('#view', v => v.textContent)).includes('Outstanding'), 'dashboard');
  await nav('Invoices');
  const rows = () => p.$$eval('tbody tr', r => r.length);
  assert.strictEqual(await rows(), 6, 'seed has 6 invoices');
  await p.select('select[aria-label="Filter by status"]', 'overdue'); await sleep(100); assert.ok(await rows() >= 2, 'overdue filter');
  await p.select('select[aria-label="Filter by status"]', 'all');
  // new invoice: validation
  await p.click('#newBtn'); await btn('Save invoice');
  assert.ok((await p.$$eval('dialog .err', e => e.map(x => x.textContent).filter(Boolean))).length >= 1, 'validation errors');
  await p.select('dialog select[aria-label=Client]', 'c2');
  await p.type('dialog input[aria-label="Line 1 description"]', 'Consulting <b>x</b>'); await p.$eval('dialog input[aria-label="Line 1 quantity"]', e => e.value = ''); await p.type('dialog input[aria-label="Line 1 quantity"]', '3'); await p.type('dialog input[aria-label="Line 1 price"]', '150.50');
  await p.$eval('dialog input[aria-label="Discount percent"]', e => e.value = ''); await p.type('dialog input[aria-label="Discount percent"]', '10');
  await sleep(100);
  // 3*150.50=451.50; -10% = 406.35 net; tax 20% = 81.27 ; total 487.62
  assert.strictEqual(await p.$eval('#edTotal', e => e.textContent), '$487.62', 'live total');
  await btn('Save invoice'); assert.strictEqual(await rows(), 7, 'invoice created');
  assert.strictEqual(await p.$$eval('#view b', b => b.length), 0, 'no injected html');
  // open it, record partial payment, overpay blocked, QR present
  await p.evaluate(() => [...document.querySelectorAll('tbody .linkbtn')].find(b => b.textContent.endsWith('-007')).click()); await sleep(150);
  assert.ok(await p.$('dialog svg.qr'), 'QR rendered');
  await btn('Mark as sent').catch(() => {}); await p.evaluate(() => [...document.querySelectorAll('dialog button')].find(b => b.textContent === 'Mark as sent')?.click()); await sleep(150);
  await p.$eval('dialog input[aria-label="Payment amount"]', e => e.value = '600'); await btn('Add payment');
  assert.strictEqual(await p.$eval('#balDue', e => e.textContent), '$487.62', 'overpay rejected');
  await p.$eval('dialog input[aria-label="Payment amount"]', e => e.value = '87.62'); await btn('Add payment');
  assert.strictEqual(await p.$eval('#balDue', e => e.textContent), '$400.00', 'partial payment');
  if (shots) { await p.screenshot({ path: shots + '/invoice.png' }); await p.emulateMediaType('print'); await p.screenshot({ path: shots + '/print.png' }); await p.emulateMediaType('screen'); }
  assert.ok((await p.$eval('dialog', d => d.textContent)).includes('partial'), 'partial status');
  await btn('Close');
  // client duplicate email
  await nav('Clients'); await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent === '+ New client').click()); await sleep(100);
  await p.type('dialog input[aria-label="Client name"]', 'Dup Co'); await p.type('dialog input[aria-label="Client email"]', 'billing@atlas.example'); await btn('Save');
  assert.ok((await p.$eval('dialog', d => d.textContent)).includes('already exists') || (await p.$eval('dialog', d => d.textContent)).includes('exists'), 'duplicate email');
  await btn('Cancel');
  // client with invoices cannot be deleted
  await p.evaluate(() => document.querySelector('tbody .btn').click()); await sleep(100); await btn('Delete');
  assert.ok(await p.$eval('#toasts', t => t.textContent.includes('has invoices')), 'delete blocked');
  await btn('Cancel');
  await p.reload({ waitUntil: 'networkidle0' }); await nav('Invoices'); assert.strictEqual(await rows(), 7, 'persisted');
  if (shots) { await p.setViewport({ width: 375, height: 800 }); await sleep(200); await p.screenshot({ path: shots + '/mobile.png' }); }
  assert.deepStrictEqual(errs, [], 'no console errors/warnings');
  await b.close(); console.log('E2E OK');
})().catch(e => { console.error('E2E FAIL', e.message); process.exit(1); });
