import { test, expect } from '@playwright/test';

test('F09 backlog is claimed once across draft and paid payroll periods', async ({ page }) => {
  test.skip(Boolean(process.env.BROWSER_QA_URL), 'Disposable local backlog fixture only');
  await page.goto('/auth/login');
  await page.getByLabel('Пользователь', { exact: true }).fill('browser@example.test');
  await page.getByLabel('Пароль', { exact: true }).fill('Browser-test-123');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page).toHaveURL(/\/orders$/);
  async function create(month) {
    await page.goto('/reports/payrolls/create');
    await page.getByLabel('Менеджер', { exact: true }).selectOption({ label: 'QA Browser' });
    await page.getByLabel('Месяц', { exact: true }).selectOption(month);
    await page.getByLabel('Год', { exact: true }).fill('2026');
    await page.getByRole('button', { name: 'Перейти', exact: true }).click();
    await expect(page).toHaveURL(/\/reports\/payrolls\/\d+$/);
    return page.url();
  }
  const first = await create('01');
  await expect(page.getByRole('cell', { name: 'F09 unpaid commission backlog', exact: true })).toBeVisible();
  await create('02');
  await expect(page.getByRole('cell', { name: 'F09 unpaid commission backlog', exact: true })).toHaveCount(0);
  await page.goto(first);
  await page.getByLabel('Статус', { exact: true }).selectOption('paid');
  const saved = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/api/reports/payrolls/'));
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  expect((await saved).status()).toBe(200);
  await expect(page.getByLabel('Статус', { exact: true })).toHaveValue('paid');
  await create('03');
  await expect(page.getByRole('cell', { name: 'F09 unpaid commission backlog', exact: true })).toHaveCount(0);
  await page.goto(first);
  await expect(page.getByRole('cell', { name: 'F09 unpaid commission backlog', exact: true })).toBeVisible();
});
