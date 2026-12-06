# InvoiceFlow

**Invoicing and payments tracker.** Create invoices with line items, tax and discounts, record partial payments, track overdue balances and print a clean invoice with a payment QR code.

**Live demo:** https://ryadlagdim.github.io/invoiceflow/

![dashboard](screenshots/dashboard.png)
![invoice](screenshots/invoice.png)
![mobile](screenshots/mobile.png)

## Features
- Clients CRUD (duplicate email blocked, clients with invoices cannot be deleted)
- Invoices with dynamic line items, discount then tax, live total, auto numbering (INV-YYYY-NNN)
- Money is computed in integer cents to avoid floating point drift
- Statuses derived from data: draft, sent, partial, overdue, paid, void
- Payments with overpayment protection
- Dashboard: outstanding, overdue, collected, payments per month, receivables ageing
- Print layout with a QR code (vendored qrcode-generator, MIT) that encodes the payment reference
- CSV export (formula-injection safe), JSON backup and validated restore

## Tests
11 unit tests (totals, discount before tax, payments, statuses, validation, ageing, numbering, backup) and a browser flow test (validation, live total $487.62 check, partial payment, overpay rejected, QR rendered, print layout, persistence).

```bash
npm install      # only needed for the browser test (puppeteer-core)
npm test         # unit tests, Node 20+
python3 -m http.server 8080 &   # then:
npm run e2e -- http://localhost:8080/
```

## Run locally
No build step. Serve the folder with any static server and open `index.html`.

## Security notes (honest)
- Data lives in your browser (`localStorage`). There is no login, no server and no sync, so it is a single-device demo. A real product needs a backend with authentication, authorization and a database.
- All user text is rendered with `textContent` (never `innerHTML`); a test checks that HTML in a field shows as text.
- A Content-Security-Policy meta tag blocks inline scripts and remote resources. A meta tag is weaker than real response headers.
- CSV export neutralises spreadsheet formulas. Imported backups are validated before they replace data.

## Structure
js/core.js logic, js/app.js UI, js/qrcode.js vendored library; `tests/` unit and browser tests.

## License
MIT
