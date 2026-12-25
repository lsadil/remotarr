import { $, icon, hydrateIcons, esc, spinner, pullToRefresh } from "./core.js";

export const stack = [];
export function pushOverlay(entry) { stack.push(entry); history.pushState({ depth: stack.length }, ""); document.body.classList.toggle("page-open", stack.some((s) => s.page)); }
export const backWaiters = [];
window.addEventListener("popstate", () => {
  const top = stack.pop(); if (top) top.close();
  document.body.classList.toggle("page-open", stack.some((s) => s.page));
  backWaiters.splice(0).forEach((r) => r());
});
/** Resolves once popstate has closed the top overlay. */
export const back = () => new Promise((r) => { backWaiters.push(r); history.back(); });

export function openPage(title, render, actions = "") {
  const el = document.createElement("section");
  el.className = "page";
  el.innerHTML = `<header class="appbar with-back"><button class="icon-btn" data-a="back">${icon("back")}</button>
    <div class="title-l">${esc(title)}</div>${actions}</header><div class="content">${spinner()}</div>`;
  document.body.appendChild(el);
  el.addEventListener("scroll", () => $(".appbar", el).classList.toggle("scrolled", el.scrollTop > 4));
  $("[data-a=back]", el).onclick = back;
  const page = { el, page: true, refresh: () => render($(".content", el), page), close() { el.classList.remove("in"); setTimeout(() => el.remove(), 260); } };
  pushOverlay(page);
  requestAnimationFrame(() => el.classList.add("in"));
  pullToRefresh(el, () => el.scrollTop, () => page.refresh());
  page.refresh();
  return page;
}

export function openSheet(html, bind) {
  const scrim = document.createElement("div"); scrim.className = "scrim";
  const el = document.createElement("div"); el.className = "sheet";
  el.innerHTML = `<div class="handle"></div>${html}`;
  document.body.append(scrim, el); hydrateIcons(el);
  const entry = { el, close() { el.classList.remove("in"); scrim.classList.remove("in"); setTimeout(() => { el.remove(); scrim.remove(); }, 260); } };
  scrim.onclick = back;
  pushOverlay(entry);
  requestAnimationFrame(() => { el.classList.add("in"); scrim.classList.add("in"); });
  bind?.(el);
  return entry;
}

export function confirmDialog(title, body, okLabel = "OK", switches = [], danger = false) {
  const sws = (Array.isArray(switches) ? switches : switches ? [switches] : []).map((s) => (typeof s === "string" ? { label: s } : s));
  return new Promise((resolve) => {
    const scrim = document.createElement("div"); scrim.className = "scrim";
    const el = document.createElement("div"); el.className = "dialog";
    el.innerHTML = `<div class="headline-s">${esc(title)}</div><div class="body">${body}</div>
      ${sws.map((s, i) => `<label class="switch-row" style="margin-top:${i ? 0 : 12}px"><span class="grow">${esc(s.label)}</span>
        <span class="switch"><input type="checkbox" data-sw ${s.on ? "checked" : ""}><span></span></span></label>`).join("")}
      <div class="actions"><button class="btn text" data-a="no">Cancel</button>
      <button class="btn ${danger ? "danger" : "filled"}" data-a="ok">${esc(okLabel)}</button></div>`;
    document.body.append(scrim, el);
    let result = { ok: false, checked: false, switches: sws.map(() => false) };
    const entry = { el, close() { el.classList.remove("in"); scrim.classList.remove("in"); setTimeout(() => { el.remove(); scrim.remove(); }, 220); resolve(result); } };
    pushOverlay(entry);
    requestAnimationFrame(() => { el.classList.add("in"); scrim.classList.add("in"); });
    scrim.onclick = back;
    $("[data-a=no]", el).onclick = back;
    $("[data-a=ok]", el).onclick = () => { const on = [...el.querySelectorAll("[data-sw]")].map((i) => i.checked); result = { ok: true, checked: !!on[0], switches: on }; back(); };
  });
}
