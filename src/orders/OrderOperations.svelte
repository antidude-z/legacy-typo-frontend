<script>
  import { onMount } from 'svelte';

  export let orderId;
  export let section = 'all';
  export let onMessage = () => {};
  export let onChanged = () => {};

  const definitions = [
    ['prepresses', 'Дизайн/препресс', 'prepress_id'],
    ['redactions', 'Редактура', 'redaction_id'],
    ['compiles', 'Сборка', 'compile_id'],
    ['others', 'Прочие работы', 'other_work_id'],
  ];
  $: visibleDefinitions = definitions.filter(([operation]) => section === 'all' ||
    (section === 'operations' && ['prepresses', 'redactions'].includes(operation)) ||
    (section === 'compile' && operation === 'compiles') ||
    (section === 'other' && operation === 'others'));
  let data = { choices: {}, operations: {} };
  let forms = Object.fromEntries(definitions.map(([operation, , foreignKey]) => [operation,
    operation === 'others' ? { title: '', amount: '', currency: 'RUB', quantity: 1 }
      : { [foreignKey]: '', quantity: 1, fitting: false }]));
  let editing = null;
  let busy = false;

  function makeForm(operation, foreignKey) {
    return operation === 'others' ? { title: '', amount: '', currency: 'RUB', quantity: 1 }
      : { [foreignKey]: data.choices[operation]?.[0]?.id ?? '', quantity: 1, fitting: false };
  }

  function setField(operation, field, value) {
    forms = { ...forms, [operation]: { quantity: 1, fitting: false, ...forms[operation], [field]: value } };
  }

  async function load() {
    const response = await fetch(`/api/orders/${orderId}/operations`);
    if (response.ok) {
      data = await response.json();
      forms = Object.fromEntries(definitions.map(([operation, , foreignKey]) => [operation, forms[operation] ?? makeForm(operation, foreignKey)]));
    }
  }

  async function add(operation, foreignKey) {
    if (busy || (operation !== 'others' && !forms[operation]?.[foreignKey])) return;
    busy = true;
    try {
      const itemId = editing?.operation === operation ? editing.id : null;
      const response = await fetch(`/api/orders/${orderId}/${operation}${itemId ? `/${itemId}` : ''}`, { method: itemId ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(forms[operation]) });
      if (!response.ok) {
        const failure = await response.json().catch(() => ({}));
        throw new Error(`Не удалось сохранить работу: ${failure.error ?? response.status}`);
      }
      const result = await response.json();
      onChanged(result.markup);
      onMessage(itemId ? 'Работа изменена' : 'Работа добавлена');
      editing = null;
      forms = { ...forms, [operation]: makeForm(operation, foreignKey) };
      await load();
    } catch (error) { onMessage(error.message); }
    finally { busy = false; }
  }

  function edit(operation, item, foreignKey) {
    editing = { operation, id: item.id };
    forms = { ...forms, [operation]: operation === 'others'
      ? { title: item.title ?? '', amount: item.amount ?? '', currency: item.currency ?? 'RUB', quantity: item.quantity }
      : { [foreignKey]: item.reference_id, quantity: item.quantity, fitting: item.fitting } };
  }

  async function remove(operation, id) {
    if (busy) return;
    busy = true;
    try {
      const response = await fetch(`/api/orders/${orderId}/${operation}/${id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Не удалось удалить работу');
      await load();
      onChanged();
    } catch (error) { onMessage(error.message); }
    finally { busy = false; }
  }

  async function restore(operation, id) {
    if (busy) return;
    busy = true;
    try {
      const response = await fetch(`/api/orders/${orderId}/${operation}/${id}/restore`, { method: 'POST' });
      if (!response.ok) throw new Error('Не удалось восстановить работу');
      await load();
      onChanged();
    } catch (error) { onMessage(error.message); }
    finally { busy = false; }
  }

  async function permanentDelete(operation, id) {
    if (busy || !data.permissions?.permanent_delete) return;
    busy = true;
    try {
      const response = await fetch(`/api/orders/${orderId}/${operation}/${id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Не удалось удалить работу окончательно');
      await load();
      onChanged();
    } catch (error) { onMessage(error.message); }
    finally { busy = false; }
  }

  onMount(load);
</script>

<div class="order-operations">
  {#each visibleDefinitions as [operation, title, foreignKey]}
    <section class="panel panel-default operation-panel">
      <div class="panel-heading">{title}</div>
      <div class="panel-body">
        {#if data.permissions?.edit}<form class="operation-form" autocomplete="off" onsubmit={(event) => { event.preventDefault(); add(operation, foreignKey); }}>
          <fieldset disabled={busy}>
          {#if operation === 'others'}
            <input class="form-control" aria-label="Название работы" maxlength="50" bind:value={forms.others.title} required />
            <input class="form-control" aria-label="Цена за одну работу" inputmode="decimal" bind:value={forms.others.amount} required />
            <select class="form-control" aria-label="Валюта" bind:value={forms.others.currency} required>
              <option value="RUB">RUB</option><option value="USD">USD</option><option value="EUR">EUR</option>
            </select>
          {:else}<select class="form-control" bind:value={forms[operation][foreignKey]} required>
            {#if forms[operation][foreignKey] && !(data.choices[operation] ?? []).some(item => item.id == forms[operation][foreignKey])}<option value={forms[operation][foreignKey]}>Unavailable work #{forms[operation][foreignKey]}</option>{/if}
            <option value="">Выберите работу</option>
            {#each data.choices[operation] ?? [] as choice}<option value={choice.id}>{choice.title}</option>{/each}
          </select>{/if}
          <input class="form-control" type="number" min="0" step={['prepresses', 'redactions'].includes(operation) ? '0.01' : '1'} value={forms[operation]?.quantity ?? 1} onchange={(event) => setField(operation, 'quantity', event.currentTarget.value)} required aria-label="Количество" />
          {#if operation === 'compiles'}<label><input type="checkbox" checked={forms[operation]?.fitting ?? false} onchange={(event) => setField(operation, 'fitting', event.currentTarget.checked)} /> Приладка</label>{/if}
          <button class="btn btn-primary btn-sm" type="submit" disabled={busy}>{editing?.operation === operation ? 'Сохранить' : 'Добавить'}</button>
          {#if editing?.operation === operation}<button class="btn btn-default btn-sm" type="button" onclick={() => editing = null}>Отмена</button>{/if}
          </fieldset>
        </form>{/if}
        <table class="table table-striped table-bordered"><thead><tr><th>Работа</th><th>Количество</th>{#if operation === 'others'}<th>Цена</th><th>Валюта</th>{/if}{#if operation === 'compiles'}<th>Приладка</th>{/if}<th>Действия</th></tr></thead><tbody>
          {#each data.operations[operation] ?? [] as item}<tr class:warning={item.deleted}><td>{operation === 'others' ? (item.title ?? `Недоступная работа #${item.reference_id}`) : ((data.choices[operation] ?? []).find((choice) => choice.id == item.reference_id)?.title ?? `#${item.reference_id}`)}</td><td>{item.quantity}</td>{#if operation === 'others'}<td>{item.missing_price ? 'Цена отсутствует' : item.amount}</td><td>{item.currency ?? '—'}</td>{/if}{#if operation === 'compiles'}<td>{item.fitting ? 'Да' : 'Нет'}</td>{/if}<td>{#if item.deleted}<span class="text-muted">Удалена</span> <button class="btn btn-default btn-xs" type="button" disabled={busy || !data.permissions?.restore} onclick={() => restore(operation, item.id)}>Восстановить</button> <button class="btn btn-danger btn-xs" type="button" disabled={busy || !data.permissions?.permanent_delete} onclick={() => permanentDelete(operation, item.id)}>Удалить окончательно</button>{:else}<button class="btn btn-default btn-xs" type="button" disabled={busy || !data.permissions?.edit} onclick={() => edit(operation, item, foreignKey)}>Изменить</button> <button class="btn btn-danger btn-xs" type="button" disabled={busy || !data.permissions?.delete} onclick={() => remove(operation, item.id)}>Удалить</button>{/if}</td></tr>{:else}<tr><td colspan={operation === 'others' ? 5 : operation === 'compiles' ? 4 : 3}>Работы не добавлены</td></tr>{/each}
        </tbody></table>
      </div>
    </section>
  {/each}
</div>