import { $, $$, pullToRefresh, animateIn } from "./core.js";
import { cache, currentView, setCurrentView, kinds, visibleViews, has } from "./state.js";

const views = {}, tops = {};
const leaveHooks = [];
export const registerView = (name, def) => { views[name] = def; };
export const onLeaveView = (fn) => leaveHooks.push(fn);
export const hasView = (name) => !!views[name];
const serviceHooks = [];
export const onServices = (fn) => serviceHooks.push(fn);

for (const b of $$("#navbar mdui-navigation-bar-item")) {
  const r = document.createElement("mdui-navigation-rail-item");
  r.value = b.value;
  r.innerHTML = b.innerHTML;
  $("#navrail").append(r);
}

export function applyServices() {
  const visible = visibleViews();
  $$("#navbar mdui-navigation-bar-item, #navrail mdui-navigation-rail-item").forEach((b) => (b.hidden = !visible.includes(b.value)));
  const k = kinds();
  for (const def of Object.values(views)) def.services?.(k);
  serviceHooks.forEach((fn) => fn(k));
}

export function showView(v) {
  const visible = visibleViews();
  if (!visible.includes(v)) v = visible[0] || "library";
  leaveHooks.forEach((fn) => fn(v));
  tops[currentView] = window.scrollY;
  setCurrentView(v);
  const def = views[v];
  $("#btn-select").hidden = !def.select;
  $("#btn-search").hidden = !def.search;
  $("#btn-scan-library").hidden = !(def.scan && has.jellyfin());
  $("#btn-filter").hidden = !def.filter;
  $("#add-fab").hidden = !def.fab;
  $("#btn-filter").classList.toggle("on", !!def.filter?.active());
  $("#navbar").value = $("#navrail").value = v;
  $$(".view").forEach((s) => s.classList.toggle("active", s.id === "view-" + v));
  const view = $("#view-" + v), seen = view.dataset.seen;
  view.dataset.seen = "1";
  $("#appbar-title").textContent = def.title;
  window.scrollTo(0, tops[v] || 0);
  const anim = animateIn(view);
  if (seen && def.show) anim.finished.then(() => currentView === v && def.show(), () => {});
  else def.show?.();
}

for (const nav of [$("#navbar"), $("#navrail")]) {
  let from = null;
  nav.addEventListener("pointerdown", () => { from = currentView; });
  nav.addEventListener("change", (e) => { if (e.target.value && e.target.value !== currentView) showView(e.target.value); });
  nav.addEventListener("click", (e) => {
    const v = e.target.closest("mdui-navigation-bar-item, mdui-navigation-rail-item")?.value;
    if (v && v === from) window.scrollTo({ top: 0, behavior: "smooth" });
  });
}
const refreshView = () => {
  const { refresh } = views[currentView];
  if (refresh === false) return;
  for (const k in cache) delete cache[k];
  refresh ? refresh() : showView(currentView);
};
$("#btn-filter").onclick = () => views[currentView].filter?.open();
pullToRefresh($("main"), () => window.scrollY, refreshView);
