import { test, expect } from '@playwright/test';

async function login(page, email = 'browser@example.test') {
  await page.goto('/auth/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill('Browser-test-123');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page).toHaveURL(/\/orders$/);
}

async function create(page) {
  await login(page);
  await page.goto('/orders/add/poly');
  await page.getByLabel('Название', { exact: true }).fill('F16 isolated order');
  await page.getByRole('button', { name: 'Создать заказ', exact: true }).click();
  await expect(page).toHaveURL(/\/orders\/\d+$/);
  const url = page.url();
  await page.getByRole('button', { name: 'Заготовки', exact: true }).click();
  return url;
}

test.beforeEach(() => {
  test.skip(Boolean(process.env.BROWSER_QA_URL), 'Disposable local F16 acceptance only');
});

test('F16 create/edit failures preserve all inputs; busy submits run once', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await create(page);
  const title = page.getByPlaceholder('Название заготовки');
  const notes = page.getByLabel('Комментарии производства', { exact: true });
  await title.fill('F16 retained');
  await notes.fill('Retained instructions');
  for (const status of [422, 403, 500, 'network']) {
    await page.route('**/api/orders/*/blanks', route => status === 'network'
      ? route.abort('failed')
      : route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ detail: `Rejected ${status}` }) }));
    await page.getByRole('button', { name: 'Новая заготовка', exact: true }).click();
    await expect(page.locator('.save-message')).toContainText(status === 'network' ? 'ошибка соединения' : `Rejected ${status}`);
    await expect(title).toHaveValue('F16 retained');
    await expect(notes).toHaveValue('Retained instructions');
    await expect(page.getByRole('button', { name: 'Новая заготовка', exact: true })).toBeEnabled();
    await page.unroute('**/api/orders/*/blanks');
  }
  let calls = 0;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/api/orders/*/blanks', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    calls++;
    await gate;
    await route.continue();
  });
  await page.getByRole('button', { name: 'Новая заготовка', exact: true }).click();
  await expect(title).toBeDisabled();
  // Programmatic repeated submit verifies the handler guard as well as disabled UI.
  await page.locator('.blank-form').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  release();
  const row = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'F16 retained', exact: true }) });
  await expect(row).toHaveCount(1);
  expect(calls).toBe(1);
  await page.unroute('**/api/orders/*/blanks');
  await row.getByRole('button', { name: 'Изменить', exact: true }).click();
  await title.fill('F16 edited input');
  await page.route('**/api/orders/*/blanks/*', route => route.fulfill({ status: 422, contentType: 'application/json', body: '{"detail":"Edit rejected"}' }));
  await page.getByRole('button', { name: 'Сохранить заготовку', exact: true }).click();
  await expect(page.locator('.save-message')).toContainText('Edit rejected');
  await expect(title).toHaveValue('F16 edited input');
  await expect(notes).toHaveValue('Retained instructions');
  await expect(page.getByRole('button', { name: 'Сохранить заготовку', exact: true })).toBeEnabled();
  expect(errors).toEqual([]);
});

test('F16 copy/delete failures stay put; confirmation, recovery and reader isolation', async ({ page }) => {
  const url = await create(page);
  await page.getByPlaceholder('Название заготовки').fill('F16 lifecycle');
  await page.getByRole('button', { name: 'Новая заготовка', exact: true }).click();
  const row = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'F16 lifecycle', exact: true }) });
  await expect(row).toBeVisible();
  await page.locator('#detail_title').fill('Dirty parent retained');
  for (const status of [422, 403, 500, 'network']) {
    await page.route('**/api/orders/*/blanks/*/copy', route => status === 'network'
      ? route.abort('failed') : route.fulfill({ status, body: '{}' }));
    await row.getByRole('button', { name: 'Копировать', exact: true }).click();
    await expect(page.locator('.save-message')).toContainText('Не удалось скопировать');
    await expect(page.locator('#detail_title')).toHaveValue('Dirty parent retained');
    await expect(row.getByRole('button', { name: 'Копировать', exact: true })).toBeEnabled();
    await page.unroute('**/api/orders/*/blanks/*/copy');
  }
  await row.getByRole('button', { name: 'Копировать', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'F16 lifecycle (копия)', exact: true })).toBeVisible();
  await expect(page.getByText('Расчет устарел.', { exact: false })).toBeVisible();
  page.once('dialog', dialog => dialog.dismiss());
  await row.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(row).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await row.getByRole('button', { name: 'Удалить', exact: true }).click();
  const deleted = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'F16 lifecycle (удалена)', exact: true }) });
  await expect(deleted).toBeVisible();
  await deleted.getByRole('button', { name: 'Восстановить', exact: true }).click();
  await expect(row).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await row.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(deleted).toBeVisible();
  // A reader's list and controls must not expose this deleted child.
  await login(page, 'reader@example.test');
  await page.goto(url);
  await page.getByRole('button', { name: 'Заготовки', exact: true }).click();
  await expect(deleted).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Восстановить', exact: true })).toHaveCount(0);
  await login(page);
  await page.goto(url);
  await page.getByRole('button', { name: 'Заготовки', exact: true }).click();
  page.once('dialog', dialog => dialog.accept());
  await deleted.getByRole('button', { name: 'Удалить окончательно', exact: true }).click();
  await expect(deleted).toHaveCount(0);
  await page.locator('#detail_title').fill('Keep failed order delete');
  const currentUrl = page.url(); // F19 retains the active #blanks tab in the URL.
  for (const status of [403, 500, 'network']) {
    await page.route('**/api/orders/*', route => route.request().method() !== 'DELETE' ? route.continue()
      : status === 'network' ? route.abort('failed') : route.fulfill({ status, body: '{}' }));
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Удалить', exact: true }).first().click();
    await expect(page.locator('.save-message')).toContainText('Не удалось удалить заказ');
    await expect(page).toHaveURL(currentUrl);
    await expect(page.locator('#detail_title')).toHaveValue('Keep failed order delete');
    await page.unroute('**/api/orders/*');
  }
});