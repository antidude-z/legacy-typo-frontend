<script>
  import { onMount } from 'svelte';
  import Calculation from './Calculation.svelte';
  import BillSelector from '../accounting/BillSelector.svelte';
  import ReportActions from '../shared/ReportActions.svelte';
  import OrderOperations from './OrderOperations.svelte';
  import { safeDestination } from '../shared/navigation.js';
  import { saveOrderSequence } from './orderSave.js';
  import { mergeOperationMarkup } from './orderMarkups.js';
  import { orderMutation } from './orderMutation.js';
  const markupTitles = { paper: 'Бумага / материал', imagesetter: 'Фотовывод', print: 'Печать', afterprint: 'Отделка / постпечать', design: 'Дизайн / препресс', redaction: 'Редактура', compile: 'Сборка', other_works: 'Прочие работы', manager: 'Менеджер' };
  export let orderId;
  export let initialTab = 'total';
  export let initialBlankId = null;
  export let onBack;
  let data = null;
  let title = '';
  let form = { format: '', printing: 0, volume: '', width: '', height: '', total: '0', status_id: 1, order_date: '', prod_date: '', deadline: '', manager_id: '', customer_id: '', bill_id: '', comment: '', files: '' };
  let message = '';
  let history = [];
  let blanks = { items: [], metadata: { printers: [], papers: [], materials: [], printer_processes: [] } };
  let blankForm = { title: '', printer_id: 0, printer_process_id: '', paper_id: '', material_id: '', colors_front: 1, colors_back: 0, cutting: 1, details_per_sheet: 1, pages_per_sheet: 0, details_per_blank: 1, different_details: 1, width: 0, height: 0, comments: '', plates: 0, self_print: false, fix_plates: false, afterprints: [] };
  let paperTypeId = '';
  let paperFormatId = '';
  let editingBlank = null;
  let overrideBlankPrice = false;
  let selectedBill = null;
  let saving = false;
  let blankSaving = false;
  let blankMutation = false;
  let parentForm;
  let savedParent = '';
  let snapshotStale = false;
  let calculationResult = null;
  $: parentState = JSON.stringify({ title, form, markups: data?.markups });
  $: dirty = !!savedParent && parentState !== savedParent;
  let activeTab = initialTab;
  const destination = safeDestination(new URLSearchParams(window.location.search).get('destination'), '/orders', window.location.origin);
  $: availablePaperTypes = blanks.metadata.paper_types?.filter((item) => !paperFormatId || blanks.metadata.papers.some((paper) => paper.type_id == item.id && paper.format_id == paperFormatId)) ?? [];
  $: availablePaperFormats = blanks.metadata.paper_formats?.filter((item) => !paperTypeId || blanks.metadata.papers.some((paper) => paper.type_id == paperTypeId && paper.format_id == item.id)) ?? [];
  $: availablePaperWeights = blanks.metadata.papers?.filter((item) => (!paperTypeId || item.type_id == paperTypeId) && (!paperFormatId || item.format_id == paperFormatId)) ?? [];
  $: availableProcesses = blanks.metadata.printer_processes?.filter((item) => !blankForm.printer_id || item.printer_id == blankForm.printer_id) ?? [];
  $: availableFields = blanks.metadata.printer_fields?.filter((item) => item.printer_id == blankForm.printer_id && (!paperFormatId || item.format_id == paperFormatId)) ?? [];
  $: selectedPrinter = blanks.metadata.printers?.find((item) => item.id == blankForm.printer_id);

  function updatePaperType(value) {
    paperTypeId = value ? Number(value) : '';
    if (!blanks.metadata.papers.some((paper) => (!value || paper.type_id == value) && paper.format_id == paperFormatId)) paperFormatId = '';
    blankForm = { ...blankForm, paper_id: '', paper_price: undefined };
    overrideBlankPrice = false;
  }

  function updatePaperFormat(value) {
    paperFormatId = value ? Number(value) : '';
    blankForm = { ...blankForm, paper_id: '', paper_price: undefined };
    overrideBlankPrice = false;
  }

  function selectPaper(value) {
    const paper = blanks.metadata.papers.find((item) => item.id == value);
    if (paper) { paperTypeId = paper.type_id; paperFormatId = paper.format_id; }
    blankForm = { ...blankForm, paper_id: value ? Number(value) : '', material_id: '', paper_price: undefined };
    overrideBlankPrice = false;
  }

  function selectMaterial(value) {
    blankForm = { ...blankForm, material_id: value ? Number(value) : '', paper_id: '', paper_price: undefined };
    overrideBlankPrice = false;
  }

  function setAfterprint(afterprint, active, parameterId = null, value = '') {
    const current = blankForm.afterprints.find((entry) => entry.id == afterprint.id) ?? { id: afterprint.id, active: false, parameters: {} };
    if (current.parameters_error) {
      blankForm = { ...blankForm, afterprints: blankForm.afterprints.map((entry) => entry.id == afterprint.id ? { ...entry, active } : entry) };
      return;
    }
    const parameters = { ...(current.parameters ?? {}) };
    const parameter_order = [...(current.parameter_order ?? Object.keys(parameters))];
    for (const parameter of afterprint.parameters) {
      if (!(parameter.id in parameters)) {
        parameters[parameter.id] = parameter.type === 'select'
          ? String(parameter.values.find((entry) => String(entry.id) === String(parameter.value))?.id ?? parameter.values[0]?.id ?? '')
          : parameter.value;
        parameter_order.push(String(parameter.id));
      }
    }
    if (parameterId !== null) parameters[parameterId] = value;
    const next = { id: afterprint.id, active, parameters, parameter_order };
    blankForm = { ...blankForm, afterprints: [...blankForm.afterprints.filter((entry) => entry.id != afterprint.id), next] };
  }
  $: automaticPlates = Math.ceil((Number(blankForm.different_details) || 1) / (Number(blankForm.details_per_sheet) || Number(blankForm.pages_per_sheet) || 1)) * ((Number(blankForm.colors_front) || 0) + (Number(blankForm.colors_back) || 0));
  function recalculatePlates() {
    if (!blankForm.fix_plates) blankForm = { ...blankForm, plates: blankForm.self_print ? Math.ceil(automaticPlates / 2) : automaticPlates };
  }
  function chooseImposition(mode) {
    blankForm = { ...blankForm, details_per_sheet: mode === 'details' ? (Number(blankForm.details_per_sheet) || 1) : 0, pages_per_sheet: mode === 'pages' ? (Number(blankForm.pages_per_sheet) || 1) : 0 };
  }

  async function load() {
    const response = await fetch(`/api/orders/${orderId}`);
    if (response.ok) {
      data = await response.json();
      calculationResult = data.calculation.snapshot?.source_snapshot_version === 2 ? data.calculation.snapshot : null;
      snapshotStale = ['stale', 'not_calculated'].includes(data.calculation.freshness);
      title = data.order.title;
      selectedBill = data.order.bill;
      form = { ...form, ...data.order, status_id: data.order.status_id ?? 1, manager_id: data.order.manager_id ?? '', customer_id: data.order.customer_id ?? '', bill_id: data.order.bill_id ?? '' };
      savedParent = JSON.stringify({ title, form, markups: data.markups });
      const historyResponse = await fetch(`/api/orders/${orderId}/history`);
      if (historyResponse.ok) history = (await historyResponse.json()).items;
      const blanksResponse = await fetch(`/api/orders/${orderId}/blanks`);
      if (blanksResponse.ok) blanks = await blanksResponse.json();
      if (initialBlankId) {
        const blank = blanks.items.find((item) => String(item.id) === String(initialBlankId));
        if (blank) editBlank(blank);
      }
    }
  }
  async function refreshChildren() {
    const [blankResponse, historyResponse] = await Promise.all([
      fetch(`/api/orders/${orderId}/blanks`), fetch(`/api/orders/${orderId}/history`),
    ]);
    if (blankResponse.ok) blanks = await blankResponse.json();
    if (historyResponse.ok) history = (await historyResponse.json()).items;
  }
  async function persist(calculate = true, close = false) {
    if (saving || blankSaving || blankMutation) throw new Error('Сохранение уже выполняется.');
    if (!parentForm.reportValidity()) throw new Error('Проверьте поля заказа.');
    saving = true;
    snapshotStale = true;
    try {
      form = { ...form, width: form.width ?? '', height: form.height ?? '', total: form.total ?? '0' };
      const state = JSON.stringify({ title, form, markups: data.markups });
      const result = await saveOrderSequence(orderId, { ...form, user_id:form.manager_id || null, customer_id:form.customer_id || null, bill_id:form.bill_id || null, title, markups: data.markups }, calculate);
      savedParent = state;
      data = { ...data, calculation: calculate ? { ...result.order.calculation, freshness: 'current', message: 'Расчет сохранен.' } : result.order.calculation };
      calculationResult = result.calculation;
      snapshotStale = !calculate;
      message = calculate ? 'Заказ сохранен и пересчитан.' : 'Заказ сохранен без пересчета.';
      if (close) window.location.href = destination;
      return result.calculation;
    } catch (error) { message = error.message || 'Ошибка соединения. Проверьте сохранение и повторите расчет.'; throw error; }
    finally { saving = false; }
  }
  async function save(calculate = true) {
    try { await persist(calculate, true); } catch { /* Keep input and error visible. */ }
  }
  async function remove() {
    if (blankMutation || blankSaving || saving) return;
    if (!window.confirm(data.order.deleted ? 'Удалить заказ окончательно?' : 'Удалить заказ?')) return;
    blankMutation = true;
    try { await orderMutation(`/api/orders/${orderId}`, { method: 'DELETE' }, 'Не удалось удалить заказ'); onBack(); }
    catch (error) { message = error.message; }
    finally { blankMutation = false; }
  }
  async function restoreOrder() {
    if (blankMutation || blankSaving || saving) return;
    blankMutation = true;
    try { await orderMutation(`/api/orders/${orderId}/restore`, { method: 'POST' }, 'Не удалось восстановить заказ'); await load(); }
    catch (error) { message = error.message; }
    finally { blankMutation = false; }
  }
  async function restoreBlank(id) {
    if (blankMutation || blankSaving || saving) return;
    blankMutation = true;
    try { await orderMutation(`/api/orders/${orderId}/blanks/${id}/restore`, { method: 'POST' }, 'Не удалось восстановить заготовку'); operationChanged(); await refreshChildren(); }
    catch (error) { message = error.message; }
    finally { blankMutation = false; }
  }
  async function addBlank() {
    if (blankSaving || blankMutation || saving) return;
    blankSaving = true;
    recalculatePlates();
    const url = editingBlank ? `/api/orders/${orderId}/blanks/${editingBlank}` : `/api/orders/${orderId}/blanks`;
    const payload = { ...blankForm };
    payload.afterprints = blankForm.afterprints.map((entry) => {
      if (!entry.parameters_error) return entry;
      return { id: entry.id, active: entry.active };
    });
    if (!overrideBlankPrice) delete payload.paper_price;
    try {
      await orderMutation(url, { method: editingBlank ? 'PATCH' : 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload) }, 'Не удалось сохранить заготовку');
      message = '';
      overrideBlankPrice = false;
      blankForm = { ...blankForm, title: '', comments: '', paper_price: undefined };
      editingBlank = null;
      operationChanged();
      await refreshChildren();
    } catch (error) { message = error.message; }
    finally { blankSaving = false; }
  }
  function editBlank(blank) {
    editingBlank = blank.id;
    overrideBlankPrice = false;
    const paper = blanks.metadata.papers.find((item) => item.id == blank.paper_id);
    paperTypeId = paper?.type_id ?? '';
    paperFormatId = paper?.format_id ?? '';
    blankForm = { ...blankForm, ...blank, afterprints: (blank.afterprints ?? []).map((entry) => ({ ...entry, parameters: entry.parameters ? { ...entry.parameters } : null, parameter_order: [...(entry.parameter_order ?? [])] })) };
  }
  async function copyBlank(id) {
    if (blankMutation || blankSaving || saving) return;
    blankMutation = true;
    try { await orderMutation(`/api/orders/${orderId}/blanks/${id}/copy`, { method: 'POST' }, 'Не удалось скопировать заготовку'); operationChanged(); await refreshChildren(); }
    catch (error) { message = error.message; }
    finally { blankMutation = false; }
  }
  async function deleteBlank(id) {
    if (blankMutation || blankSaving || saving) return;
    const blank = blanks.items.find(item => item.id === id);
    if (!window.confirm(blank?.deleted ? 'Удалить заготовку окончательно?' : 'Удалить заготовку?') || blankMutation) return;
    blankMutation = true;
    const url = blank?.deleted ? `/api/orders/${orderId}/blanks/${id}/permanent` : `/api/orders/${orderId}/blanks/${id}`;
    try { await orderMutation(url, { method: 'DELETE' }, blank?.deleted ? 'Не удалось удалить заготовку окончательно' : 'Не удалось удалить заготовку'); operationChanged(); await refreshChildren(); }
    catch (error) { message = error.message; }
    finally { blankMutation = false; }
  }
  function operationChanged(markup = null) {
    if (markup) {
      data = { ...data, markups: mergeOperationMarkup(data.markups, markup) };
    }
    snapshotStale = true;
    calculationResult = null;
  }
  function showTab(tab) {
    activeTab = tab;
    if (window.location.hash !== `#${tab}`) window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${tab}`);
  }
  onMount(() => {
    const syncHash = () => {
      const value = window.location.hash.slice(1);
      if (['total', 'operations', 'blanks', 'compile', 'other', 'history'].includes(value)) activeTab = value;
    };
    window.addEventListener('hashchange', syncHash);
    load();
    return () => window.removeEventListener('hashchange', syncHash);
  });
</script>

{#if data}
<div class="container-fluid order-detail"><div class="row"><div class="col-sm-12"><h1 class="page-header">{data.order.title} <small>({data.order.type})</small></h1></div></div>
  <Calculation storedCalculation={data.calculation} canEdit={(data.permissions?.edit ?? false) && !saving} onCalculate={() => persist(true)} stale={dirty || snapshotStale} result={calculationResult} />
  <ReportActions kind="orders" identity={orderId} disabled={dirty || snapshotStale || saving} />
  <div class="row"><div class="col-sm-12"><form autocomplete="off" bind:this={parentForm} onsubmit={(event) => { event.preventDefault(); save(); }}>
    <fieldset disabled={!data.permissions?.edit || saving}>
    <div class="row"><div class="col-md-4"><div class="form-group"><label for="detail_title">Название</label><input class="form-control" id="detail_title" bind:value={title} /></div></div><div class="col-md-2"><div class="form-group"><label for="detail_format">Формат</label><input class="form-control" id="detail_format" value={data.order.order_type === 'wide' ? `${form.width}×${form.height}` : form.format} oninput={(event) => form.format = event.currentTarget.value} readonly={data.order.order_type === 'wide'} /></div></div><div class="col-md-2"><div class="form-group"><label for="detail_printing">Тираж</label><input class="form-control" id="detail_printing" type="number" bind:value={form.printing} /></div></div><div class="col-md-2"><div class="form-group"><label for="detail_volume">Объем</label><input class="form-control" id="detail_volume" bind:value={form.volume} /></div></div><div class="col-md-2"><div class="form-group"><label for="detail_total">Стоимость продажи</label><input class="form-control" id="detail_total" type="text" inputmode="decimal" bind:value={form.total} /></div></div></div>
    {#if data.order.order_type === 'wide'}<div class="row"><div class="col-md-6"><div class="form-group"><label for="detail_width">Ширина</label><small class="text-muted">м</small><input class="form-control" id="detail_width" type="text" inputmode="decimal" bind:value={form.width} required /></div></div><div class="col-md-6"><div class="form-group"><label for="detail_height">Высота</label><small class="text-muted">м</small><input class="form-control" id="detail_height" type="text" inputmode="decimal" bind:value={form.height} required /></div></div></div>{/if}
    <div class="row"><div class="col-md-3"><div class="form-group"><label for="detail_status">Статус заказа</label><select class="form-control" id="detail_status" bind:value={form.status_id}>{#if form.status_id && !data.metadata.statuses.some(item => item.id == form.status_id)}<option value={form.status_id}>Unavailable # {form.status_id}</option>{/if}{#each data.metadata.statuses as item}<option value={item.id}>{item.title}</option>{/each}</select></div></div><div class="col-md-3"><div class="form-group"><label for="detail_order_date">Дата заказа</label><input class="form-control" id="detail_order_date" type="date" bind:value={form.order_date} /></div></div><div class="col-md-3"><div class="form-group"><label for="detail_prod_date">Дата производства</label><input class="form-control" id="detail_prod_date" type="date" bind:value={form.prod_date} /></div></div><div class="col-md-3"><div class="form-group"><label for="detail_deadline">Дедлайн</label><input class="form-control" id="detail_deadline" type="date" bind:value={form.deadline} /></div></div></div>
    <div class="row"><div class="col-md-4"><div class="form-group"><label for="detail_manager">Менеджер</label><select class="form-control" id="detail_manager" bind:value={form.manager_id}>{#if form.manager_id && !data.metadata.managers.some(item => item.id == form.manager_id)}<option value={form.manager_id}>Unavailable # {form.manager_id}</option>{/if}{#each data.metadata.managers as item}<option value={item.id}>{item.title}</option>{/each}</select></div></div><div class="col-md-4"><div class="form-group"><label for="detail_customer">Заказчик</label><select class="form-control" id="detail_customer" bind:value={form.customer_id}><option value="">- Выберите -</option>{#if form.customer_id && !data.metadata.customers.some(item => item.id == form.customer_id)}<option value={form.customer_id}>Unavailable # {form.customer_id}</option>{/if}{#each data.metadata.customers as item}<option value={item.id}>{item.title}</option>{/each}</select></div></div><div class="col-md-4"><div class="form-group"><BillSelector bind:value={form.bill_id} bind:selectedBill /></div></div></div>
    <div class="row"><div class="col-md-6"><div class="form-group"><label for="detail_files">Файлы</label><textarea class="form-control" id="detail_files" rows="2" bind:value={form.files}></textarea></div></div><div class="col-md-6"><div class="form-group"><label for="detail_comment">Примечания</label><textarea class="form-control" id="detail_comment" rows="2" bind:value={form.comment}></textarea></div></div></div>
    </fieldset>
    {#if data.permissions?.edit}<button class="btn btn-primary" type="submit" disabled={saving}>Сохранить</button> <button class="btn btn-default" type="button" disabled={saving} onclick={() => save(false)}>Сохранить и закрыть без пересчета</button>{/if} <button class="btn btn-default" type="button" onclick={onBack}>Назад</button> {#if data.order.deleted && data.permissions?.restore}<button class="btn btn-info" type="button" disabled={blankMutation || blankSaving || saving} onclick={restoreOrder}>Восстановить заказ</button>{/if} {#if data.permissions?.delete}<button class="btn btn-danger" type="button" disabled={blankMutation || blankSaving || saving} onclick={remove}>{data.order.deleted ? 'Удалить окончательно' : 'Удалить'}</button>{/if} {#if message}<span class="save-message">{message}</span>{/if}</form></div></div>
  <div class="row"><div class="col-sm-12"><ul class="nav-tabs-static">{#each [['total', 'Общие сведения'], ['operations', 'Дизайн/препресс'], ['blanks', 'Заготовки'], ['compile', 'Сборка'], ['other', 'Прочие работы'], ['history', 'История']] as tab}<li class:active={activeTab === tab[0]}><button type="button" onclick={() => showTab(tab[0])}>{tab[1]}</button></li>{/each}</ul></div></div>
  {#if activeTab === 'operations' || activeTab === 'compile' || activeTab === 'other'}<OrderOperations {orderId} section={activeTab} onMessage={(value) => message = value} onChanged={operationChanged} />{/if}
  <div class="row"><div class="col-sm-12"><div class="panel panel-default"><div class="panel-heading">Общие сведения</div><div class="panel-body">{#if activeTab === 'total'}<p>Стоимость: {data.calculation.total}</p><p class="text-muted">{data.calculation.message}</p><table class="table table-striped"><thead><tr><th>Состав заказа</th><th>Активна</th><th>Скидка/наценка</th></tr></thead><tbody>{#each data.markups as markup}<tr><td>{markupTitles[markup.type] ?? markup.type}</td><td><input type="checkbox" checked={markup.active} disabled={!data.permissions?.edit || saving} onchange={(event) => markup.active = event.currentTarget.checked} /></td><td><input class="form-control input-sm" type="number" disabled={!data.permissions?.edit || saving} bind:value={markup.value} /></td></tr>{/each}</tbody></table>{/if}{#if activeTab === 'blanks'}<h3>Заготовки</h3>{#if data.permissions?.edit}<form class="blank-form" autocomplete="off" onsubmit={(event) => { event.preventDefault(); addBlank(); }}><fieldset disabled={blankSaving || blankMutation || saving}><div class="blank-price"><p>Сохраненная цена за единицу (RUB): {blankForm.paper_price ?? 'будет взята из каталога'}</p><label><input type="checkbox" bind:checked={overrideBlankPrice} /> Указать цену вручную</label>{#if overrideBlankPrice}<label for="blank_paper_price">Цена бумаги/материала (RUB)</label><input id="blank_paper_price" class="form-control" type="text" inputmode="decimal" bind:value={blankForm.paper_price} required />{:else}<p class="text-muted">При смене бумаги/материала используется текущая цена каталога. Без смены сохраняется прежняя цена.</p>{/if}</div><input class="form-control" placeholder="Название заготовки" bind:value={blankForm.title} required /><label for="blank_printer">Печатная машина</label><select id="blank_printer" class="form-control" bind:value={blankForm.printer_id} onchange={() => { blankForm = { ...blankForm, printer_process_id: '', cutting: 1 }; }}><option value={0}>Без печати</option>{#if blankForm.printer_id && !blanks.metadata.printers.some(item => item.id == blankForm.printer_id)}<option value={blankForm.printer_id}>Unavailable # {blankForm.printer_id}</option>{/if}{#each blanks.metadata.printers as item}<option value={item.id}>{item.title}</option>{/each}</select>{#if selectedPrinter?.need_imagesetter}<label class="blank-afterprint"><input type="checkbox" bind:checked={blankForm.self_print} onchange={recalculatePlates} /> Самооборот (печать «сам на себя»)</label>{/if}<div class="row"><div class="col-md-6"><label>Цвета лица<input class="form-control" type="number" min="0" bind:value={blankForm.colors_front} oninput={recalculatePlates} /></label></div><div class="col-md-6"><label>Цвета оборота<input class="form-control" type="number" min="0" bind:value={blankForm.colors_back} oninput={recalculatePlates} /></label></div></div><div class="row"><div class="col-md-6"><label>Импозиция: детали на листе<input class="form-control" type="number" min="0" bind:value={blankForm.details_per_sheet} oninput={() => chooseImposition("details")} /></label></div><div class="col-md-6"><label>Импозиция: страницы на листе<input class="form-control" type="number" min="0" bind:value={blankForm.pages_per_sheet} oninput={() => chooseImposition("pages")} /></label></div></div><label>Комментарии производства<textarea class="form-control" bind:value={blankForm.comments}></textarea></label><label><input type="checkbox" bind:checked={blankForm.fix_plates} /> Зафиксировать пластины</label><label>Пластины<input class="form-control" type="number" min="0" readonly={!blankForm.fix_plates} bind:value={blankForm.plates} /></label><label for="blank_process">Процесс печати</label><select id="blank_process" class="form-control" bind:value={blankForm.printer_process_id}><option value="">Процесс не выбран</option>{#if blankForm.printer_process_id && !availableProcesses.some(item => item.id == blankForm.printer_process_id)}<option value={blankForm.printer_process_id}>Unavailable # {blankForm.printer_process_id}</option>{/if}{#each availableProcesses as item}<option value={item.id}>{item.title}</option>{/each}</select>{#if data.order.order_type !== 'wide'}<label for="blank_paper_type">Вид бумаги</label><select id="blank_paper_type" class="form-control" value={paperTypeId} onchange={(event) => updatePaperType(event.currentTarget.value)}><option value="">- Все виды -</option>{#each availablePaperTypes as item}<option value={item.id}>{item.title}</option>{/each}</select><label for="blank_paper_format">Формат бумаги</label><select id="blank_paper_format" class="form-control" value={paperFormatId} onchange={(event) => updatePaperFormat(event.currentTarget.value)}><option value="">- Все форматы -</option>{#each availablePaperFormats as item}<option value={item.id}>{item.title}</option>{/each}</select><select class="form-control" aria-label="Бумага заготовки" value={blankForm.paper_id} onchange={(event) => selectPaper(event.currentTarget.value)}><option value="">Плотность бумаги</option>{#if blankForm.paper_id && !availablePaperWeights.some(item => item.id == blankForm.paper_id)}<option value={blankForm.paper_id}>Unavailable paper #{blankForm.paper_id}</option>{/if}{#each availablePaperWeights as item}<option value={item.id}>{item.weight} г/м² — {item.title}</option>{/each}</select><label for="blank_cutting">Раскрой большого листа</label><select id="blank_cutting" class="form-control" bind:value={blankForm.cutting}><option value={1}>Без раскроя (1)</option>{#each availableFields.filter(item => item.pieces !== 1) as item}<option value={item.pieces}>{item.pieces} ({item.paper_width}×{item.paper_height})</option>{/each}</select>{/if}<select class="form-control" aria-label="Материал заготовки" value={blankForm.material_id} onchange={(event) => selectMaterial(event.currentTarget.value)}><option value="">Материал не выбран</option>{#if blankForm.material_id && !blanks.metadata.materials.some(item => item.id == blankForm.material_id)}<option value={blankForm.material_id}>Unavailable # {blankForm.material_id}</option>{/if}{#each blanks.metadata.materials as item}<option value={item.id}>{item.title}</option>{/each}</select>{#if data.order.order_type === "wide"}<div class="row"><div class="col-md-6"><small class="text-muted">Единица: м</small><label>Ширина заготовки<input class="form-control" type="number" min="0" step="0.01" bind:value={blankForm.width} /></label></div><div class="col-md-6"><small class="text-muted">Единица: м</small><label>Высота заготовки<input class="form-control" type="number" min="0" step="0.01" bind:value={blankForm.height} /></label></div></div>{/if}<input class="form-control" type="number" min="1" placeholder="Деталей в заготовке" bind:value={blankForm.details_per_blank} /><input class="form-control" type="number" min="0" placeholder="Разных деталей" bind:value={blankForm.different_details} oninput={recalculatePlates} /><h4>Отделка / постпечать</h4>{#each blanks.metadata.afterprints as item}<div class="blank-afterprint"><label title={item.tooltip}><input type="checkbox" checked={blankForm.afterprints.some((entry) => entry.id == item.id && entry.active)} onchange={(event) => setAfterprint(item, event.currentTarget.checked)} /> {item.title}</label>{#if blankForm.afterprints.find((entry) => entry.id == item.id)?.parameters_error}<p class="text-warning">Исторические параметры не удалось прочитать. Исходные данные будут сохранены без изменений.</p>{/if}{#each item.parameters as parameter}<label class="blank-parameter">{parameter.title}{#if parameter.type === 'select'}<select class="form-control" aria-label={parameter.title} disabled={!!blankForm.afterprints.find((entry) => entry.id == item.id)?.parameters_error} value={blankForm.afterprints.find((entry) => entry.id == item.id)?.parameters?.[parameter.id] ?? parameter.value} onchange={(event) => setAfterprint(item, true, parameter.id, event.currentTarget.value)}>{#if blankForm.afterprints.find((entry) => entry.id == item.id)?.parameters?.[parameter.id] != null && !parameter.values.some((value) => String(value.id) === String(blankForm.afterprints.find((entry) => entry.id == item.id)?.parameters?.[parameter.id]))}<option value={blankForm.afterprints.find((entry) => entry.id == item.id)?.parameters?.[parameter.id]}>Историческое значение: {blankForm.afterprints.find((entry) => entry.id == item.id)?.parameters?.[parameter.id]}</option>{/if}{#each parameter.values as value}<option value={String(value.id)}>{value.value}</option>{/each}</select>{:else}<input class="form-control" aria-label={parameter.title} disabled={!!blankForm.afterprints.find((entry) => entry.id == item.id)?.parameters_error} value={blankForm.afterprints.find((entry) => entry.id == item.id)?.parameters?.[parameter.id] ?? parameter.value} oninput={(event) => setAfterprint(item, true, parameter.id, event.currentTarget.value)} />{/if}</label>{/each}</div>{/each}<button class="btn btn-default" type="submit" disabled={blankSaving || blankMutation}>{blankSaving ? 'Сохранение…' : (editingBlank ? 'Сохранить заготовку' : 'Новая заготовка')}</button>{#if editingBlank}<button class="btn btn-default" type="button" onclick={() => (editingBlank = null)}>Отмена</button>{/if}</fieldset></form>{/if}{#if blanks.items.length}<table class="table table-striped"><thead><tr><th>Название</th><th>Печатная машина</th><th>Бумага</th><th>Цветность</th><th>Себестоимость</th><th>Действия</th></tr></thead><tbody>{#each blanks.items as blank}<tr class:warning={blank.deleted}><td>{blank.title}{blank.deleted ? " (удалена)" : ""}</td><td>{blank.printer}</td><td>{blank.paper}</td><td>{blank.colors_front} / {blank.colors_back}</td><td>{blank.cost}</td><td>{#if blank.deleted}{#if blanks.permissions?.restore}<button class="btn btn-xs btn-info" type="button" disabled={blankMutation || blankSaving || saving} onclick={() => restoreBlank(blank.id)}>Восстановить</button>{/if}{#if blanks.permissions?.permanent_delete}<button class="btn btn-xs btn-danger" type="button" disabled={blankMutation || blankSaving || saving} onclick={() => deleteBlank(blank.id)}>Удалить окончательно</button>{/if}{:else}{#if data.permissions?.edit}<button class="btn btn-xs btn-primary" type="button" disabled={blankMutation || blankSaving || saving} onclick={() => editBlank(blank)}>Изменить</button> <button class="btn btn-xs btn-info" type="button" disabled={blankMutation || blankSaving || saving} onclick={() => copyBlank(blank.id)}>Копировать</button>{/if}{#if blanks.permissions?.delete}<button class="btn btn-xs btn-danger" type="button" disabled={blankMutation || blankSaving || saving} onclick={() => deleteBlank(blank.id)}>Удалить</button>{/if}{/if}</td></tr>{/each}</tbody></table>{:else}<p>Заготовки не введены.</p>{/if}{/if}{#if activeTab === 'history'}<h3>История изменений</h3>{#if history.length}<table class="table table-bordered table-striped"><thead><tr><th>Дата</th><th>Сотрудник</th><th>Действие</th></tr></thead><tbody>{#each history as item}<tr><td>{item.date}</td><td>{item.user}</td><td>{item.comment}</td></tr>{/each}</tbody></table>{:else}<p>История изменений пуста.</p>{/if}{/if}</div></div></div></div>
</div>
{:else}<div class="container-fluid"><p>Загрузка заказа...</p></div>{/if}
