import { $, $$, icon, hydrateIcons, esc, spinner, pullToRefresh } from "./core.js";

export const stack = [];
export function pushOverlay(entry) { stack.push(entry); history.pushState({ depth: stack.length }, ""); document.body.classList.toggle("page-open", stack.some((s) => s.page)); }
const backWaiters = [];
window.addEventListener("popstate", () => {
  const top = stack.pop(); if (top) top.close();
  document.body.classList.toggle("page-open", stack.some((s) => s.page));
  backWaiters.splice(0).forEach((r) => r());
});
export const back = () => new Promise((r) => { backWaiters.push(r); history.back(); });

export function openPage(title, render, actions = "", { pull = true } = {}) {
  const el = document.createElement("section");
  el.className = "page";
  el.innerHTML = `<mdui-top-app-bar scroll-behavior="elevate"><mdui-button-icon data-a="back" aria-label="Back">${icon("back")}</mdui-button-icon>
    <mdui-top-app-bar-title>${esc(title)}</mdui-top-app-bar-title>${actions}</mdui-top-app-bar><div class="content">${spinner()}</div>`;
  document.body.appendChild(el);
  $("mdui-top-app-bar", el).scrollTarget = el;
  $("[data-a=back]", el).onclick = back;
  const page = { el, page: true, refresh: () => render($(".content", el), page), close() { el.classList.remove("in"); setTimeout(() => { el.remove(); mdui.removeColorScheme(el); }, 260); } };
  pushOverlay(page);
  requestAnimationFrame(() => el.classList.add("in"));
  if (pull) pullToRefresh(el, () => el.scrollTop, () => page.refresh());
  page.refresh();
  return page;
}

export function openSheet(html, bind) {
  // an older message would cover the sheet's bottom buttons
  $$("mdui-snackbar").forEach((s) => (s.open = false));
  const scrim = document.createElement("div"); scrim.className = "scrim";
  const el = document.createElement("div"); el.className = "sheet";
  el.innerHTML = `<div class="handle"></div>${html}`;
  document.body.append(scrim, el); hydrateIcons(el);
  const entry = { el, close() { el.classList.remove("in"); scrim.classList.remove("in"); setTimeout(() => { el.remove(); scrim.remove(); }, 260); } };
  scrim.onclick = back;
  pushOverlay(entry);
  requestAnimationFrame(() => { el.classList.add("in"); scrim.classList.add("in"); });
  dragToClose(el);
  bind?.(el);
  return entry;
}

function dragToClose(el) {
  let y0 = null, x0 = 0, dy = 0, t0 = 0;
  el.addEventListener("touchstart", (e) => {
    if (el.scrollTop > 0 && !e.target.closest(".handle")) return;
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; t0 = e.timeStamp;
  }, { passive: true });
  el.addEventListener("touchmove", (e) => {
    if (y0 === null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    if (Math.abs(e.touches[0].clientX - x0) > dy) dy = 0;
    if (dy) { el.style.transition = "none"; el.style.transform = `translateY(${dy}px)`; }
  }, { passive: true });
  el.addEventListener("touchend", (e) => {
    if (y0 === null) return;
    y0 = null;
    el.style.transition = el.style.transform = "";
    if (dy > el.offsetHeight / 3 || (dy > 40 && dy / Math.max(1, e.timeStamp - t0) > 0.5)) back();
  });
}

export function confirmDialog(title, body, okLabel = "OK", switches = [], danger = false) {
  const sws = (Array.isArray(switches) ? switches : switches ? [switches] : []).map((s) => (typeof s === "string" ? { label: s } : s));
  return new Promise((resolve) => {
    const el = document.createElement("mdui-dialog");
    el.headline = title;
    el.innerHTML = `<div class="dlg-body">${body}</div>
      ${sws.map((s, i) => `<label class="switch-row" style="margin-top:${i ? 0 : 12}px"><span class="grow">${esc(s.label)}</span>
        <mdui-switch data-sw ${s.on ? "checked" : ""}></mdui-switch></label>`).join("")}
      <mdui-button slot="action" variant="text" data-a="no">Cancel</mdui-button>
      <mdui-button slot="action" class="${danger ? "danger" : ""}" data-a="ok">${esc(okLabel)}</mdui-button>`;
    document.body.append(el);
    let result = { ok: false, checked: false, switches: sws.map(() => false) };
    const entry = { el, close() { el.addEventListener("closed", () => el.remove(), { once: true }); el.open = false; resolve(result); } };
    pushOverlay(entry);
    requestAnimationFrame(() => { el.open = true; });
    el.addEventListener("overlay-click", back);
    $("[data-a=no]", el).onclick = back;
    $("[data-a=ok]", el).onclick = () => { const on = [...el.querySelectorAll("[data-sw]")].map((i) => i.checked); result = { ok: true, checked: !!on[0], switches: on }; back(); };
  });
}
