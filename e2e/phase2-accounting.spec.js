import { test, expect } from '@playwright/test';

test('SC08 deleted bill removes draft commission; restore recovers the linked order', async ({ page }) => {
  test.skip(Boolean(process.env.BROWSER_QA_URL), 'Owned local Phase2 fixture only');
  await page.goto('/auth/login');
  await page.getByLabel('Пользователь', { exact: true }).fill('browser@example.test');
  await page.getByLabel('Пароль', { exact: true }).fill('Browser-test-123');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page).toHaveURL(/\/orders$/);
  const headers = { 'X-CSRF-Token': (await (await page.request.get('/api/csrf-token')).json()).token };
  const billResponse = await page.request.post('/api/accounting/bills', { headers, data: {
    number: 'SC08-browser', bill_date: '2024-01-01', amount: '100', paid: true, closed: true, filed: true,
  } });
  expect(billResponse.status()).toBe(200);
  const billId = (await billResponse.json()).id;
  const created = await page.request.post('/api/orders/add/poly', { headers,
    form: { order_title: 'SC08 browser active bill', order_printing: '10', order_total: '100' } });
  expect(created.status()).toBe(200);
  const orderId = (await created.json()).id;
  expect((await page.request.put(`/api/orders/${orderId}`, { headers, data: { bill_id: billId } })).status()).toBe(200);
  await page.goto('/reports/payrolls/create');
  await page.getByLabel('Менеджер', { exact: true }).selectOption({ label: 'QA Browser' });
  await page.getByLabel('Месяц', { exact: true }).selectOption('04');
  await page.getByLabel('Год', { exact: true }).fill('2026');
  await page.getByRole('button', { name: 'Перейти', exact: true }).click();
  await expect(page).toHaveURL(/\/reports\/payrolls\/\d+$/);
  const title = page.getByRole('cell', { name: 'SC08 browser active bill', exact: true });
  await expect(title).toBeVisible();
  expect((await page.request.delete(`/api/accounting/bills/${billId}`, { headers })).status()).toBe(200);
  await page.reload();
  await expect(title).toHaveCount(0);
  expect((await page.request.post(`/api/accounting/bills/${billId}/restore`, { headers })).status()).toBe(200);
  await page.reload();
  await expect(title).toBeVisible();
  const linked = (await (await page.request.get(`/api/orders/${orderId}`)).json()).order;
  expect(linked.bill_id).toBe(billId);
  const current = page.url();
  await page.getByLabel('Оклад', { exact: true }).fill('1000000');
  const rejected = page.waitForResponse(response => response.request().method() === 'PATCH'
    && response.url().includes('/api/reports/payrolls/'));
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  expect((await rejected).status()).toBe(422);
  await expect(page.getByRole('alert')).toContainText('Некорректный оклад');
  await expect(page.getByLabel('Оклад', { exact: true })).toHaveValue('1000000');
  await expect(page).toHaveURL(current);
  await page.getByLabel('Оклад', { exact: true }).fill('123.45');
  const saved = page.waitForResponse(response => response.request().method() === 'PATCH'
    && response.url().includes('/api/reports/payrolls/'));
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  expect((await saved).status()).toBe(200);
  await page.reload();
  await expect(page.getByLabel('Оклад', { exact: true })).toHaveValue('123.45');
  await page.getByLabel('Статус', { exact: true }).selectOption('paid');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.getByLabel('Оклад', { exact: true })).toBeDisabled();
  await expect(page.getByLabel('Статус', { exact: true })).toBeEnabled();
  await page.getByLabel('Статус', { exact: true }).selectOption('calc');
  await expect(page.getByLabel('Оклад', { exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.getByLabel('Оклад', { exact: true })).toBeEnabled();
  await expect(page.getByLabel('Оклад', { exact: true })).toHaveValue('123.45');
});
