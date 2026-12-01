export function canEditPayroll(data) {
  return data?.can_edit === true && data?.item?.status !== 'paid';
}

export function canChangePayrollStatus(data) {
  return data?.can_edit === true && Boolean(data?.item);
}