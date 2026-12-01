<script>
  import { onMount } from 'svelte';
  import Navigation from './shared/Navigation.svelte';
  import Login from './administration/auth/Login.svelte';
  import Orders from './orders/Orders.svelte';
  import OrderForm from './orders/OrderForm.svelte';
  import OrderDetail from './orders/OrderDetail.svelte';
  import Prices from './orders/pricing/Prices.svelte';
  import PriceCatalog from './orders/pricing/PriceCatalog.svelte';
  import PriceEditor from './orders/pricing/PriceEditor.svelte';
  import ReferenceDictionary from './production/ReferenceDictionary.svelte';
  import ReferenceInventory from './production/ReferenceInventory.svelte';
  import { inventoryRoute } from './production/inventory.js';
  import ReferencePrinters from './production/ReferencePrinters.svelte';
  import PrinterChildren from './production/PrinterChildren.svelte';
  import { printerChildRoute } from './production/printerRoutes.js';
  import ReferenceAfterprints from './production/ReferenceAfterprints.svelte';
  import { afterprintRoute } from './production/afterprintRoutes.js';
  import ReferenceCompiles from './orders/ReferenceCompiles.svelte';
  import { compileRoute } from './orders/compileRoutes.js';
  import ReferenceWorks from './orders/ReferenceWorks.svelte';
  import { workRoute } from './orders/workRoutes.js';
  import ReferenceCustomers from './orders/ReferenceCustomers.svelte';
  import { customerRoute } from './orders/customerRoutes.js';
  import ReferenceUsers from './administration/ReferenceUsers.svelte';
  import { employeeRoute } from './administration/employeeRoutes.js';
  import AccountingPayers from './accounting/AccountingPayers.svelte';
  import { payerRoute, billRoute, paymentRoute } from './accounting/accountingRoutes.js';
  import AccountingPayment from './accounting/AccountingPayment.svelte';
  import { safeDestination, orderRoute } from './shared/navigation.js';
  import ReportSettings from './shared/ReportSettings.svelte';
  import { reportSettingsRoute } from './shared/reportRoutes.js';
  import AccountingBills from './accounting/AccountingBills.svelte';
  import Payroll from './accounting/Payroll.svelte';
  import { payrollRoute } from './accounting/payrollRoutes.js';
  import Permissions from './administration/Permissions.svelte';
  import { permissionRoute } from './administration/permissionRoutes.js';
  import Register from './administration/auth/Register.svelte';
  import PasswordReset from './administration/auth/PasswordReset.svelte';
  import { authRoute } from './administration/auth/authRoutes.js';
  import MainOptions from './administration/MainOptions.svelte';

  let session = { authenticated: false, user: null, menu: [] };
  let error = '';
  let sessionLoaded = false;
  let path = window.location.pathname;
  $: orderPath = orderRoute(path, window.location.hash);
  $: createPath = path.match(/^\/orders\/add\/(book|poly|wide|souvenir)$/);
  $: copyPath = path.match(/^\/orders\/(\d+)\/copy\/?$/);
  $: pricePath = path.match(/^\/prices\/([a-z]+)\/(\d+)\/?$/);
  $: catalogPath = path.match(/^\/prices\/([a-z]+)\/?$/);
  $: priceEditorPath = path.match(/^\/prices\/([a-z]+)\/(\d+)\/(?:(create)|(\d+)(?:\/(edit|delete))?)\/?$/);
  $: recalculatePricePath = path.match(/^\/prices\/([a-z]+)\/recalculate\/?$/);
  $: referencePath = path.match(/^\/(?:options|references)\/(paper-type|paper-format|measures|customer-group)(?:\/(create|\d+)(?:\/(edit|delete|restore))?)?\/?$/);
  $: inventoryPath = inventoryRoute(path);
  $: printerPath = path.match(/^\/references\/printers(?:\/(create|\d+)(?:\/(edit|delete|restore))?)?\/?$/);
  $: printerChildPath = printerChildRoute(path);
  $: afterprintPath = afterprintRoute(path);
  $: compilePath = compileRoute(path);
  $: workPath = workRoute(path);
  $: customerPath = customerRoute(path);
  $: employeePath = employeeRoute(path);
  $: payerPath = payerRoute(path);
  $: billPath = billRoute(path);
  $: paymentPath = paymentRoute(path);
  $: reportSettingsPath = reportSettingsRoute(path);
  $: payrollPath = payrollRoute(path);
  $: permissionsPath = permissionRoute(path);
  $: authPath = authRoute(path);

  async function loadSession() {
    const response = await fetch('/api/session');
    session = await response.json();
    sessionLoaded = true;
  }

  async function login(credentials) {
    const body = new URLSearchParams(credentials);
    const response = await fetch('/api/auth/login', { method: 'POST', body, redirect: 'manual' });
    // Browsers expose manual redirects as opaque responses (status 0).
    if (response.status === 303 || response.type === 'opaqueredirect') {
      window.location.href = '/orders';
      return;
    }
    error = (await response.json()).message;
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/auth/login';
  }

  onMount(async () => {
    if (recalculatePricePath) { window.location.replace(`/prices/${recalculatePricePath[1]}`); return; }
    await loadSession();
    if (path === '/') { window.location.replace(session.authenticated ? '/orders' : '/auth/login'); return; }
  });
</script>

<svelte:head>
  <title>Типография</title>
</svelte:head>

<Navigation menu={session.business_access ? session.menu : []} user={session.user} registrationEnabled={session.public_registration_enabled === true} onLogout={logout} />
{#if path === '/auth/login'}
  <Login {error} registrationEnabled={session.public_registration_enabled === true} onSubmit={login} />
{:else if authPath?.kind === 'register'}
  {#if sessionLoaded && session.public_registration_enabled}<Register />{:else if sessionLoaded}<div class="container-fluid"><div class="alert alert-info">Регистрация отключена. Обратитесь к администратору.</div></div>{/if}
{:else if authPath?.kind === 'request'}
  <PasswordReset kind="request" />
{:else if authPath?.kind === 'reset'}
  <PasswordReset kind="reset" token={authPath.token} />
{:else if sessionLoaded && session.authenticated && !session.business_access}
  <div class="container-fluid"><div class="alert alert-info">Доступ ожидает одобрения администратора. Обратитесь к администратору для назначения роли.</div></div>
{:else if !sessionLoaded}
  <div class="container-fluid">Загрузка…</div>
{:else if priceEditorPath}
  <PriceEditor kind={priceEditorPath[1]} itemId={priceEditorPath[2]} priceId={priceEditorPath[4]} action={priceEditorPath[3] ? 'create' : (priceEditorPath[5] ?? 'edit')} />
{:else if pricePath}
  <Prices kind={pricePath[1]} itemId={pricePath[2]} />
{:else if catalogPath}
  <PriceCatalog kind={catalogPath[1]} />
{:else if referencePath}
  <ReferenceDictionary kind={referencePath[1]} identity={referencePath[2] === 'create' ? null : referencePath[2]} action={referencePath[2] === 'create' ? 'create' : (referencePath[3] ?? (referencePath[2] ? 'edit' : 'list'))} />
{:else if inventoryPath}
  <ReferenceInventory kind={inventoryPath.kind} identity={inventoryPath.identity} action={inventoryPath.action} />
{:else if reportSettingsPath}
  <ReportSettings {...reportSettingsPath} />
  {:else if payrollPath}
  <Payroll {...payrollPath} />
{:else if permissionsPath}
  <Permissions />
{:else if path === '/options/main'}
  <MainOptions />
{:else if paymentPath}
  <AccountingPayment {...paymentPath} />
{:else if billPath}
  <AccountingBills {...billPath} />
{:else if payerPath}
  <AccountingPayers {...payerPath} />
{:else if employeePath}
  <ReferenceUsers {...employeePath} />
{:else if customerPath}
  <ReferenceCustomers {...customerPath} />
{:else if workPath}
  <ReferenceWorks {...workPath} />
{:else if compilePath}
  <ReferenceCompiles {...compilePath} />
{:else if afterprintPath}
  <ReferenceAfterprints {...afterprintPath} />
{:else if printerChildPath}
  <PrinterChildren {...printerChildPath} />
{:else if printerPath}
  <ReferencePrinters identity={printerPath[1] === 'create' ? null : printerPath[1]} action={printerPath[1] === 'create' ? 'create' : (printerPath[2] ?? (printerPath[1] ? 'show' : 'list'))} />
{:else if copyPath}
  <OrderForm sourceId={copyPath[1]} onSaved={(id) => (window.location.href = `/orders/${id}`)} />
{:else if createPath}
  <OrderForm orderType={createPath[1]} onSaved={(id) => (window.location.href = `/orders/${id}`)} />
{:else if orderPath}
  <OrderDetail orderId={orderPath.orderId} initialTab={orderPath.tab} initialBlankId={orderPath.blankId} onBack={() => (window.location.href = safeDestination(new URLSearchParams(window.location.search).get('destination'), '/orders', window.location.origin))} />
{:else if path === '/orders'}
  <Orders onUnauthenticated={() => (window.location.href = '/auth/login')} />
{:else}
  <main class="app-placeholder"><h1>Типография</h1><p>Раздел ожидает переноса функциональности.</p></main>
{/if}
