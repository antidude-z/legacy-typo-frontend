// Only activation is authoritative after a child mutation: keep dirty percentages.
export function mergeOperationMarkup(markups, activated) {
  if (!activated) return markups;
  return markups.some((entry) => entry.type === activated.type)
    ? markups.map((entry) => entry.type === activated.type ? { ...entry, active: activated.active } : entry)
    : [...markups, { ...activated }];
}