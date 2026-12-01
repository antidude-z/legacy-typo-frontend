# C4-aligned frontend

The user's `C4_Legacy.pdf` describes administration, order management, production
and accounting, a common UI and one shared database. This Svelte application
mirrors those business boundaries without changing its routes or backend contract.

```
src/
  main.js                 # browser entry, installs shared CSRF fetch
  App.svelte              # navigation and route composition
  administration/
    auth/                 # login, registration and password reset
  orders/
    pricing/              # catalog/history editor and pricing helpers
  production/             # printers, finishing, stock and dictionaries
  accounting/             # bills, payers, payments and payroll
  shared/                 # navigation, reports and CSRF helpers
  styles.css
```

Customers, prepress work and assembly belong to order management; production owns
printers, materials, paper and finishing. Accounting owns the order's bill selector
as well as bills/payment/payroll screens. Report controls remain shared because
orders and accounting both use them. Roles remain capability-based; this layout
does not assign permissions by directory or create an extra director-only service.

Use explicit relative imports across features; no alias layer or new framework is
required. Unit tests under `tests/` import the real feature files; Playwright stays
in `e2e/`. Run `npm test`, `npm run build`, and `npm run test:e2e` from this repository.
Playwright starts the backend's disposable `scripts.qa.browser_fixture` locally.

`dist/`, `test-results/`, `playwright-report/` and dependency caches are generated;
do not commit them. Lockfiles and regression tests are required source, not cleanup.
For the backend/package mapping see the backend's `docs/architecture.md`.