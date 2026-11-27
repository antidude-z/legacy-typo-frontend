import { test, expect } from '@playwright/test';

test('F14 payment requisites save and reopen through controlled report settings', async ({ page }) => {
  await page.goto('/auth/login');
  await page.getByLabel('Пользователь', { exact: true }).fill('browser@example.test');
  await page.getByLabel('Пароль', { exact: true }).fill('Browser-test-123');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page).toHaveURL(/\/orders$/);
  await page.goto('/options/reports/order_payment/edit');
  await expect(page.getByRole('heading', { name: 'Реквизиты заявки на оплату' })).toBeVisible();
  const fields = page.locator('textarea[id^="payment_"]');
  await expect(fields).toHaveCount(20);
  const ids = await fields.evaluateAll(elements => elements.map(element => element.id));
  for (const id of ids) {
    await page.locator(`#${id}`).fill(`00 Synthetic ${id}\nSecond line`);
  }
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page).toHaveURL(/\/options\/reports$/);
  await page.goto('/options/reports/order_payment/edit');
  for (const id of ids) {
    await expect(page.locator(`#${id}`)).toHaveValue(`00 Synthetic ${id}\nSecond line`);
  }
  // Invalid response must not discard operator input or navigate away.
  await page.route('**/api/report-settings/order_payment', async route => {
    if (route.request().method() === 'PATCH') {
      await route.fulfill({ status: 422, json: { detail: 'Synthetic validation failure' } });
    } else await route.continue();
  });
  await page.locator('#payment_recipient_bik').fill('001234567');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Проверьте поля');
  await expect(page.locator('#payment_recipient_bik')).toHaveValue('001234567');
});