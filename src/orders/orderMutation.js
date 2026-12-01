// Mutations must not clear editor state or navigate until the server confirms them.
export async function orderMutation(url, options, label, request = fetch) {
  let response;
  try {
    response = await request(url, options);
  } catch {
    throw new Error(`${label}: ошибка соединения. Результат не подтвержден; проверьте список перед повтором.`);
  }
  if (response.ok) return;
  const body = await response.json().catch(() => ({}));
  const detail = body.message ?? body.detail ?? body.error;
  // Keep the machine-readable diagnostic in the client contract as well as
  // the translated message shown by the editor.
  const reason = body.error === 'missing_blank_price'
    ? 'Цена бумаги/материала не найдена. Добавьте цену в каталог или укажите цену вручную.'
    : Array.isArray(detail) ? detail.map(item => `${(item.loc ?? []).join('.')}: ${item.msg}`).join('; ')
      : typeof detail === 'string' ? detail : `HTTP ${response.status}`;
  throw new Error(`${label}: ${reason}`);
}