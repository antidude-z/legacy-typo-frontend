export async function saveOrderSequence(orderId, payload, calculate, request = fetch) {
  const saved = await request(`/api/orders/${orderId}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  if (!saved.ok) throw new Error('Не удалось сохранить заказ. Проверьте введенные данные.');
  const order = await saved.json();
  if (!calculate) return { order, calculation: null };
  const response = await request(`/api/orders/${orderId}/recalculate`, { method: 'POST' });
  if (!response.ok) throw new Error('Заказ сохранен, но расчет не выполнен. Повторите расчет.');
  return { order, calculation: await response.json() };
}