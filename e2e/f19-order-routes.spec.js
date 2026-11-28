import { test, expect } from '@playwright/test';

test('F19 legacy order bookmarks open the corresponding editor tabs', async ({ page }) => {
  test.skip(Boolean(process.env.BROWSER_QA_URL), 'Disposable local F19 acceptance only');
  await page.goto('/auth/login');
  await page.getByLabel('Пользователь', { exact: true }).fill('browser@example.test');
  await page.getByLabel('Пароль', { exact: true }).fill('Browser-test-123');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page).toHaveURL(/\/orders$/);
  await page.goto('/orders/add/poly');
  await page.getByLabel('Название', { exact: true }).fill('F19 route order');
  await page.getByRole('button', { name: 'Создать заказ', exact: true }).click();
  await expect(page).toHaveURL(/\/orders\/(\d+)$/);
  const orderId = page.url().split('/').pop();
  for (const [suffix, tab] of [['/edit', 'Общие сведения'], ['/prepresses/create', 'Дизайн/препресс'], ['/compiles', 'Сборка'], ['/others/7/edit', 'Прочие работы'], ['/blanks/create', 'Заготовки']]) {
    await page.goto(`/orders/${orderId}${suffix}`);
    await expect(page.locator('.nav-tabs-static li.active')).toHaveText(tab);
    await expect(page.getByText('Раздел ожидает переноса функциональности.')).toHaveCount(0);
  }
  await page.goto(`/orders/${orderId}#history`);
  await expect(page.locator('.nav-tabs-static li.active')).toHaveText('История');
  await page.getByRole('button', { name: 'Заготовки', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/orders/${orderId}#blanks$`));
  await page.getByRole('button', { name: 'История', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/orders/${orderId}#history$`));
});