import { esc, slotIcon, load, save } from "./core.js";
import { openSheet } from "./overlays.js";

/** tabs: [{ id, label, render: () => html, click: (target) => void }]; re-renders and calls changed() after every click. */
export function openFilterSheet(tabs, changed) {
  let active = tabs[0].id;
  openSheet(`<mdui-tabs class="fs-tabs" value="${active}" full-width>${tabs.map((t) => `<mdui-tab value="${t.id}">${esc(t.label)}</mdui-tab>`).join("")}</mdui-tabs>
    <div class="fs-body"></div>`, (el) => {
    const body = el.querySelector(".fs-body");
    const paint = () => { body.innerHTML = tabs.find((t) => t.id === active).render(); };
    el.querySelector("mdui-tabs").addEventListener("change", (e) => { active = e.target.value; paint(); });
    body.addEventListener("click", (e) => { tabs.find((t) => t.id === active).click(e.target); paint(); changed?.(); });
    paint();
  });
}

export const nextTri = (state) => ((state || 0) + 1) % 3;
const box = (state) => `<mdui-checkbox ${state === 1 ? "checked" : ""} ${state === 2 ? "indeterminate" : ""}>${slotIcon("close", "indeterminate-icon")}</mdui-checkbox>`;
export const triRow = (key, label, state) => `<div class="fs-row" data-tri="${key}">${box(state || 0)}<span>${esc(label)}</span></div>`;
export const checkRow = (key, label, on) => `<div class="fs-row" data-check="${key}">${box(on ? 1 : 0)}<span>${esc(label)}</span></div>`;
export const sortRow = (key, label, current, asc) => `<mdui-list-item class="fs-sort" data-sort="${key}" ${key === current ? "active" : ""} headline="${esc(label)}">
  ${key === current ? slotIcon(asc ? "arrowUp" : "arrowDown") : `<span slot="icon" class="fs-ic"></span>`}</mdui-list-item>`;
export const choiceChips = (key, options, current) => `<div class="chips fs-chips">${options.map(([v, label]) =>
  `<mdui-chip variant="filter" ${v === current ? "selected" : ""} data-choice="${key}" data-v="${v}">${esc(label)}</mdui-chip>`).join("")}</div>`;
export const sheetLabel = (text) => `<div class="fs-label">${esc(text)}</div>`;

/** A saved filter/sort state ({ sort, asc, filters, … }) with a save() method. */
export function viewState(key, defaults) {
  const view = { ...defaults, ...load(key, {}) };
  Object.defineProperty(view, "save", { value: () => save(key, view) });
  return view;
}
/** defs: [[key, label, test]], states: { key: 0 | 1 include | 2 exclude } */
export function triFilter(defs, states) {
  const tests = defs.filter(([k]) => states[k]).map(([k, , test]) => (x) => !!test(x) === (states[k] === 1));
  return (x) => tests.every((t) => t(x));
}
export const isFiltered = (states) => Object.values(states || {}).some(Boolean);
/** sorts: { key: { label, asc, cmp } } */
export const sorter = (sorts, view, fallback) => {
  const s = sorts[view.sort] || sorts[fallback];
  return (a, b) => (view.asc ? 1 : -1) * s.cmp(a, b);
};
export const filterTab = (defs, states) => ({
  id: "filter", label: "Filter",
  render: () => defs().map(([k, label]) => triRow(k, label, states()[k])).join(""),
  click: (t) => { const r = t.closest("[data-tri]"); if (r) states()[r.dataset.tri] = nextTri(states()[r.dataset.tri]); },
});
export const sortTab = (sorts, view) => ({
  id: "sort", label: "Sort",
  render: () => Object.entries(sorts()).map(([k, s]) => sortRow(k, s.label, view.sort, view.asc)).join(""),
  click: (t) => {
    const r = t.closest("[data-sort]"); if (!r) return;
    if (view.sort === r.dataset.sort) view.asc = !view.asc;
    else { view.sort = r.dataset.sort; view.asc = sorts()[view.sort].asc; }
  },
});
