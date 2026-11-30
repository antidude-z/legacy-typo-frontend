import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  test.skip(Boolean(process.env.BROWSER_QA_URL), 'Owned local production references only');
  await page.goto('/auth/login');
  await page.getByLabel('Пользователь', { exact: true }).fill('browser@example.test');
  await page.getByLabel('Пароль', { exact: true }).fill('Browser-test-123');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page).toHaveURL(/\/orders$/);
});

for (const type of ['book', 'poly', 'wide']) {
  test(`Phase2 combined ${type} production entry, finishing, work, copy and reports`, async ({ page }) => {
    await page.goto(`/orders/add/${type}`);
    await page.getByLabel('Название', { exact: true }).fill(`P2 combined ${type}`);
    await page.getByLabel('Тираж', { exact: true }).fill('10');
    if (type === 'wide') {
      await page.getByLabel('Ширина', { exact: true }).fill('2');
      await page.getByLabel('Высота', { exact: true }).fill('1.5');
    }
    await page.getByRole('button', { name: 'Создать заказ', exact: true }).click();
    await expect(page).toHaveURL(/\/orders\/\d+$/);
    const id = Number(page.url().split('/').pop());
    await page.getByRole('button', { name: 'Заготовки', exact: true }).click();
    const count = type === 'wide' ? 1 : 2;
    for (let index = 0; index < count; index++) {
      await page.getByPlaceholder('Название заготовки').fill(`P2 ${type} blank ${index}`);
      if (type === 'wide') {
        await page.getByLabel('Материал заготовки', { exact: true }).selectOption('97001');
        await page.getByLabel('Ширина заготовки', { exact: true }).fill('2');
        await page.getByLabel('Высота заготовки', { exact: true }).fill('1.5');
      } else {
        await page.getByLabel('Бумага заготовки', { exact: true }).selectOption('97001');
        await page.getByLabel('Цвета лица', { exact: true }).fill('4');
        await page.getByLabel('Цвета оборота', { exact: true }).fill('4');
        if (type === 'book' && index === 1) {
          await page.getByLabel('Импозиция: страницы на листе', { exact: true }).fill('2');
        }
      }
      const printer = page.locator('select').filter({ has: page.locator('option', { hasText: 'P2 press' }) });
      await printer.selectOption('97001');
      if (type === 'wide') {
        await page.locator('select').filter({ has: page.locator('option', { hasText: 'P2 separate' }) }).selectOption('97001');
      }
      await page.getByLabel('Комментарии производства', { exact: true }).fill(`P2 ${type} production note`);
      await page.getByLabel('P2 finishing', { exact: true }).check();
      await expect(page.getByLabel('P2 finishing count', { exact: true })).toHaveValue('1');
      if (index === 1) {
        await page.getByLabel('Зафиксировать пластины', { exact: true }).check();
        await page.getByLabel('Пластины', { exact: true }).fill('3');
      }
      const saved = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith(`/orders/${id}/blanks`));
      await page.getByRole('button', { name: 'Новая заготовка', exact: true }).click();
      expect((await saved).status()).toBe(200);
      await expect(page.getByRole('cell', { name: `P2 ${type} blank ${index}`, exact: true })).toBeVisible();
    }
    for (const [tab, heading, label] of [['Дизайн/препресс', 'Дизайн/препресс', 'P2 design'], ['Дизайн/препресс', 'Редактура', 'P2 edit'], ['Сборка', 'Сборка', 'P2 binding']]) {
      // Wide jobs intentionally expose only their supported operation tabs.
      if (type === 'wide') break;
      const button = page.getByRole('button', { name: tab, exact: true });
      await button.click();
      const section = page.locator('.operation-panel').filter({ has: page.locator('.panel-heading', { hasText: heading }) });
      await section.locator('select').first().selectOption({ label });
      await section.getByRole('button', { name: 'Добавить', exact: true }).click();
      await expect(section.getByRole('cell', { name: label, exact: true })).toBeVisible();
    }
    await page.getByRole('button', { name: 'Прочие работы', exact: true }).click();
    const other = page.locator('.operation-panel').filter({ has: page.locator('.panel-heading', { hasText: 'Прочие работы' }) });
    await other.getByLabel('Название работы').fill('P2 outsourced');
    await other.getByLabel('Цена за одну работу').fill('5');
    await other.getByRole('button', { name: 'Добавить', exact: true }).click();
    await expect(other.getByRole('cell', { name: 'P2 outsourced', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Общие сведения', exact: true }).click();
    const calculated = page.waitForResponse(r => r.url().endsWith(`/orders/${id}/recalculate`));
    await page.getByRole('button', { name: 'Пересчитать', exact: true }).click();
    const response = await calculated;
    expect(response.status()).toBe(200);
    const result = await response.json();
    expect(Number(result.components.paper)).toBeGreaterThan(0);
    expect(Number(result.components.print)).toBeGreaterThan(0);
    expect(Number(result.components.afterprint)).toBeGreaterThan(0);
    expect(Number(result.components.other_works)).toBe(5);
    if (type !== 'wide') {
      expect(Number(result.components.design)).toBe(4);
      expect(Number(result.components.redaction)).toBe(3);
      expect(Number(result.components.compile)).toBeGreaterThan(0);
    }
    expect(Object.keys(result.blanks)).toHaveLength(count);
    await page.reload();
    const order = (await (await page.request.get(`/api/orders/${id}`)).json()).order;
    expect(order.title).toBe(`P2 combined ${type}`);
    const blanks = (await (await page.request.get(`/api/orders/${id}/blanks`)).json()).items;
    expect(blanks).toHaveLength(count);
    for (const blank of blanks) {
      expect(Number(blank.paper_price)).toBe(type === 'wide' ? 4 : 7);
      expect(blank.afterprints[0].parameters['97001']).toBe('1');
    }
    const transcript = await page.request.get(`/reports/order_transcript/item/${id}`);
    expect(transcript.status()).toBe(200);
    expect(await transcript.text()).toContain(`P2 ${type} blank`);
    // Legacy report aliases dispatch the wide template by order type.
    const suffix = '';
    expect((await page.request.get(`/reports/order_passport${suffix}/item/${id}`)).status()).toBe(200);
    expect((await page.request.get(`/reports/order_economy${suffix}/item/${id}`)).status()).toBe(200);
    await page.goto(`/orders/${id}/copy`);
    await page.getByRole('button', { name: 'Копировать заказ', exact: true }).click();
    await expect(page).toHaveURL(/\/orders\/\d+$/);
    expect(Number(page.url().split('/').pop())).not.toBe(id);
  });
}