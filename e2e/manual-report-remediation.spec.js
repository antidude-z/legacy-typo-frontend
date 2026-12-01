import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/auth/login');
  await page.getByLabel('Пользователь', { exact: true }).fill('browser@example.test');
  await page.getByLabel('Пароль', { exact: true }).fill('Browser-test-123');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page).toHaveURL(/\/orders$/);
});

test('BIL-B01 filter stays open during editing, apply and reset', async ({ page }) => {
  await page.goto('/accounting/bills');
  const filter = page.locator('details');
  await filter.locator('summary').click();
  await page.locator('#bill_filter_text').fill('manual-report');
  await page.locator('#bill_filter_from').fill('2024-01-01');
  await expect(filter).toHaveAttribute('open', '');
  await page.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect(filter).toHaveAttribute('open', '');
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(filter).toHaveAttribute('open', '');
});

test('CAL wide editor excludes sheet paper and derives format in metres', async ({ page }) => {
  await page.goto('/orders/add/wide');
  await page.getByLabel('Название', { exact: true }).fill('Manual wide remediation');
  await page.getByLabel('Ширина', { exact: true }).fill('2');
  await page.getByLabel('Высота', { exact: true }).fill('3');
  await expect(page.locator('#order_format')).toHaveValue('2×3');
  await expect(page.locator('#order_format')).toHaveAttribute('readonly', '');
  await page.getByRole('button', { name: 'Создать заказ', exact: true }).click();
  await expect(page).toHaveURL(/\/orders\/\d+$/);
  await page.getByRole('button', { name: 'Заготовки', exact: true }).click();
  await expect(page.locator('#blank_paper_type')).toHaveCount(0);
  await expect(page.getByLabel('Бумага заготовки')).toHaveCount(0);
  await expect(page.getByLabel('Материал заготовки')).toBeVisible();
  await expect(page.getByText('Единица: м', { exact: true })).toHaveCount(2);
});

test('BIL-B02 CAL-B027 work tabs have distinct operation families', async ({ page }) => {
  await page.goto('/orders/add/poly');
  await page.getByLabel('Название', { exact: true }).fill('Manual work tabs');
  await page.getByRole('button', { name: 'Создать заказ', exact: true }).click();
  await expect(page).toHaveURL(/\/orders\/\d+$/);
  for (const [tab, titles] of [
    ['Дизайн/препресс', ['Дизайн/препресс', 'Редактура']],
    ['Сборка', ['Сборка']], ['Прочие работы', ['Прочие работы']],
  ]) {
    await page.getByRole('button', { name: tab, exact: true }).click();
    await expect(page.locator('.operation-panel .panel-heading')).toHaveText(titles);
  }
  await expect(page.locator('.operation-form')).toHaveAttribute('autocomplete', 'off');
});

test('CAL-B025 only one plates input with and without imagesetter', async ({ page }) => {
  await page.goto('/orders/add/poly');
  await page.getByLabel('Название', { exact: true }).fill('Manual plates');
  await page.getByRole('button', { name: 'Создать заказ', exact: true }).click();
  await expect(page).toHaveURL(/\/orders\/\d+$/);
  const id = Number(new URL(page.url()).pathname.split('/').pop());
  const metadata = (await (await page.request.get(`/api/orders/${id}/blanks`)).json()).metadata;
  await page.getByRole('button', { name: 'Заготовки', exact: true }).click();
  await expect(page.getByLabel('Пластины', { exact: true })).toHaveCount(1);
  const printer = await page.evaluate(async () => {
    const response = await fetch('/api/references/printers', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:'Manual imagesetter press',need_imagesetter:true,production_poly:true})});
    if (!response.ok) throw new Error(`Printer create: ${response.status}`);
    return response.json();
  });
  await page.reload();
  await page.getByRole('button', { name: 'Заготовки', exact: true }).click();
  await page.locator('#blank_printer').selectOption(String(printer.id));
  await expect(page.getByLabel('Пластины', { exact: true })).toHaveCount(1);
  await expect(page.getByText('Самооборот', { exact: false })).toBeVisible();
  await expect(page.locator('#blank_cutting')).toHaveValue('1');
});

test('REF-B01 B02 B03 cancelling reference creation leaves no draft rows', async ({ page }) => {
  const cases = [
    ['/options/paper-type', '/api/options/paper-type', 'items'],
    ['/references/paper', '/api/references/paper', 'items'],
    ['/references/printers', '/api/references/printers', 'items'],
    ['/references/printers/97001/processes', '/api/references/printers/97001/processes/items', 'items'],
    ['/references/printers/97001/processes/97001/stages', '/api/references/printers/97001/processes/97001/stages/items', 'items'],
  ];
  for (const [path, api, key] of cases) {
    const before = (await (await page.request.get(api)).json())[key];
    await page.goto(`${path}/create`);
    await expect(page.getByRole('button', { name: 'Сохранить', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Отменить', exact: true }).click();
    if (path.includes('/processes')) {
      await expect(page).not.toHaveURL(/\/create$/);
    } else {
      await expect(page).toHaveURL(new RegExp(`${path}$`));
    }
    const after = (await (await page.request.get(api)).json())[key];
    expect(after).toEqual(before);
  }
});

test('REF-C01 paper-type bookmark renders dictionary rather than placeholder', async ({ page }) => {
  await page.goto('/references/paper-type');
  await expect(page.getByRole('heading', { name:'Виды бумаги', exact:true })).toBeVisible();
  await expect(page.getByText('Раздел ожидает переноса функциональности.')).toHaveCount(0);
});

test('REF-C02 paper selected first synchronizes type and format on first choice', async ({ page }) => {
  await page.goto('/orders/add/poly');
  await page.getByLabel('Название', { exact:true }).fill('Paper selection coherence');
  await page.getByRole('button', { name:'Создать заказ', exact:true }).click();
  await expect(page).toHaveURL(/\/orders\/\d+$/);
  const id = Number(new URL(page.url()).pathname.split('/').pop());
  const {metadata} = await (await page.request.get(`/api/orders/${id}/blanks`)).json();
  const paper = metadata.papers.find(row => row.id === 97001);
  expect(paper).toBeTruthy();
  await page.getByRole('button', { name:'Заготовки', exact:true }).click();
  await page.getByLabel('Бумага заготовки', { exact:true }).selectOption(String(paper.id));
  await expect(page.getByLabel('Бумага заготовки', { exact:true })).toHaveValue(String(paper.id));
  await expect(page.locator('#blank_paper_type')).toHaveValue(String(paper.type_id));
  await expect(page.locator('#blank_paper_format')).toHaveValue(String(paper.format_id));
  const types = new Set(metadata.papers.filter(row => row.format_id === paper.format_id).map(row => String(row.type_id)));
  const options = await page.locator('#blank_paper_type option').evaluateAll(rows => rows.map(row => row.value).filter(Boolean));
  expect(options.every(value => types.has(value))).toBe(true);
});