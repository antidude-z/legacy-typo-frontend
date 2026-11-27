import { test, expect } from '@playwright/test';

test('F11 every print iteration and production metadata survive reopen', async ({ page }) => {
  test.skip(Boolean(process.env.BROWSER_QA_URL), 'Disposable local F11 fixture only');
  await page.goto('/auth/login');
  await page.getByLabel('Пользователь', { exact: true }).fill('browser@example.test');
  await page.getByLabel('Пароль', { exact: true }).fill('Browser-test-123');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page).toHaveURL(/\/orders$/);
  await page.goto('/orders/89501');
  const calculated = page.waitForResponse(r => r.url().endsWith('/api/orders/89501/recalculate'));
  await page.getByRole('button', { name: 'Пересчитать', exact: true }).click();
  const result = await (await calculated).json();
  expect(Number(result.components.print)).toBe(1020);
  expect(result.blanks['89501'].details.print_iterations).toHaveLength(2);
  const blank = page.locator('details').filter({ has: page.locator('summary').filter({ hasText: 'F11 blank' }) });
  await blank.locator('summary').click();
  await expect(blank.getByRole('heading', { name: 'Печать 1: 50 → 51; 510.00', exact: true })).toBeVisible();
  await expect(blank.getByRole('heading', { name: 'Печать 2: 50 → 51; 510.00', exact: true })).toBeVisible();
  await expect(blank.getByText('Формат печатного листа: 320x450 мм')).toBeVisible();
  await expect(blank.getByText(/F11 finishing glue:.*F11-unit/).first()).toBeVisible();
  await page.reload();
  await blank.locator('summary').click();
  await expect(blank.getByRole('heading', { name: 'Печать 1: 50 → 51; 510.00', exact: true })).toBeVisible();
  await expect(blank.getByRole('heading', { name: 'Печать 2: 50 → 51; 510.00', exact: true })).toBeVisible();
  await expect(blank.getByText('Формат печатного листа: 320x450 мм')).toBeVisible();
});