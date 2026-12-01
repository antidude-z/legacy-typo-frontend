<script>
  import { priceError } from './pricing/pricing.js';
  export let canEdit = false;
  export let onCalculate;
  export let stale = false;
  export let result = null;
  let error = '';
  let busy = false;
  async function calculate() {
    if (busy || !canEdit) return;
    busy = true;
    error = '';
    try {
    result = await onCalculate(); error = '';
    } catch (failure) { error = failure.message || priceError(0); }
    finally { busy = false; }
  }
  const names = { design: 'Дизайн/препресс', redaction: 'Редактура', paper: 'Бумага', imagesetter: 'Фотовывод', print: 'Печать', afterprint: 'Постпечать', compile: 'Сборка', other_works: 'Прочие работы', manager: 'Менеджер' };
  export let storedCalculation = null;
</script>

{#if canEdit}<button type="button" class="btn btn-info" disabled={busy} onclick={calculate}>{busy ? 'Пересчёт…' : 'Пересчитать'}</button>{/if}
{#if stale}<p class="alert alert-warning">Расчет устарел. Сохраните и пересчитайте заказ перед формированием документов.</p>{:else if storedCalculation}<span class="calculation-status text-muted">{storedCalculation.message}</span>{/if}
{#if error}<div class="alert alert-danger">{error}</div>{/if}
{#if result && !stale}
  {#if result.missing.length}<div class="alert alert-danger">Не найдены цены: {result.missing.join(', ')}</div>{/if}
  <table class="table table-bordered"><thead><tr><th>Состав заказа</th><th>Базовая стоимость</th><th>Скидка/наценка</th><th>Итоговая стоимость</th></tr></thead><tbody>
    {#each Object.entries(result.markups) as [key, row]}<tr><td>{names[key] ?? key}</td><td>{row.base}</td><td>{key === 'manager' ? result.manager_markup : row.markup}</td><td>{row.total}</td></tr>{/each}
  </tbody><tfoot><tr><th>Расчетная стоимость</th><td>{result.base}</td><td>Цена изделия: {result.item}</td><td>{result.result}</td></tr><tr><th>Стоимость продажи</th><td colspan="3">{result.stored_total}</td></tr></tfoot></table>
  {#each Object.entries(result.work_details) as [kind, rows]}
    {#if rows.length}
      <h4>{names[kind] ?? kind}</h4>
      <table class="table table-bordered table-striped"><thead><tr><th>Название</th><th>Кол-во</th><th>Цена</th><th>Стоимость</th></tr></thead><tbody>
        {#each rows as row}<tr><td>{row.title}</td><td>{row.quantity}</td><td>{row.price}</td><td>{row.cost}</td></tr>{/each}
      </tbody></table>
      {#if kind === 'compile'}
        {#each rows as row}
          {#each row.stages ?? [] as stage}
            <details><summary>{stage.title}: {stage.payment_count}</summary>
              <p>Отбраковка: {stage.waste}; совместно: {stage.together}; работ: {stage.work_count}</p>
              {#each Object.values(stage.materials) as material}<p>{material.title}: {material.quantity} × {material.price} = {material.cost}</p>{/each}
            </details>
          {/each}
        {/each}
      {/if}
    {/if}
  {/each}
  {#each Object.entries(result.blanks) as [id, blank]}
    <details><summary>{blank.details.title} — {blank.cost}</summary>
      <p>Тираж: {blank.details.printing}</p>
      {#if blank.details.production}
        <p>Производство: {blank.details.production.colors_front}/{blank.details.production.colors_back} цветов; резка {blank.details.production.cutting}; формат {blank.details.production.width}×{blank.details.production.height} {blank.details.production.units?.dimensions ?? ''}</p>
      {/if}
      <p>Бумага: {blank.details.paper.cost ?? '0'}; фотовывод: {blank.details.imagesetter.cost ?? '0'}</p>
      {#if blank.details.paper.print_list_size}<p>Формат печатного листа: {blank.details.paper.print_list_size} мм</p>{/if}
      {#each (blank.details.print_iterations ?? [{ details: blank.details.print, pl_start: '', pl_count: '', cost: '' }]) as iteration}
        <h5>Печать {iteration.index !== undefined ? iteration.index + 1 : ''}: {iteration.pl_start} → {iteration.pl_count}; {iteration.cost}</h5>
        {#each iteration.details?.stages ?? [] as stage}
          <p>{stage.title}: {stage.payment_count} × {stage.price} = {stage.cost}</p>
        {/each}
      {/each}
      {#each blank.details.afterprint as work}
        {#each work.steps as step}
          <h5>{step.details.title}</h5>
          {#each step.details.stages as stage}
            <p>{stage.title}: {stage.payment_count} × {stage.price} = {stage.cost}</p>
            {#each stage.materials as material}<p>{material.title}: {material.quantity} {material.measure ?? ''} × {material.price} = {material.cost}</p>{/each}
          {/each}
        {/each}
      {/each}
    </details>
  {/each}
{/if}