import { $, $$, icon, esc, size, snack, fail, empty } from "./core.js";
import { call } from "./state.js";
import { stack, pushOverlay, back, openSheet, confirmDialog } from "./overlays.js";
import { qb, tick } from "./live.js";

// ================================================================== DOWNLOADS
export const isPaused = (t) => /paused|stopped/i.test(t.state);
export const isDone = (t) => t.progress >= 1;
export const fmtEta = (s) => (s > 0 && s < 8640000) ? (s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.floor(s % 3600 / 60)).padStart(2, "0")}` : `${Math.max(1, Math.round(s / 60))} min`) : "";
export const speed = (b) => `${size(b || 0)}/s`;
export let dlFilter = "all", dlKey = "";
/** Rebuild the rows on the next render (e.g. when the tab is shown again). */
export const redrawDownloads = () => { dlKey = ""; };

export function dlLine(t) {
  if (/error|missingFiles/i.test(t.state)) return "Error";
  if (isPaused(t)) return isDone(t) ? "Done · paused" : `Paused · ${Math.round(t.progress * 100)}%`;
  if (isDone(t)) return `Done · ↑ ${speed(t.upspeed)}`;
  if (/stalled|meta/i.test(t.state)) return `${Math.round(t.progress * 100)}% · waiting for peers`;
  return `${Math.round(t.progress * 100)}% · ${speed(t.dlspeed)}${fmtEta(t.eta) ? " · " + fmtEta(t.eta) : ""}`;
}

export function renderDownloads() {
  const el = $("#dl-view");
  if (qb.err && !Object.keys(qb.t).length) { el.innerHTML = empty("download", esc(qb.err)); dlKey = ""; return; }
  $("#dl-speed").textContent = `↓ ${speed(qb.server.dl_info_speed)}   ↑ ${speed(qb.server.up_info_speed)}`;
  const all = Object.values(qb.t).sort((a, b) => (b.added_on || 0) - (a.added_on || 0));
  const list = all.filter((t) => dlFilter === "all" || (dlFilter === "active" ? !isDone(t) : isDone(t)));
  const key = dlFilter + "|" + list.map((t) => t.hash).join(",");
  if (key !== dlKey) {
    dlKey = key;
    const n = (f) => all.filter(f).length;
    $("#dl-chips").innerHTML = [["all", "All", all.length], ["active", "Active", n((t) => !isDone(t))], ["done", "Done", n(isDone)]]
      .map(([v, l, c]) => `<button class="chip ${dlFilter === v ? "on" : ""}" data-f="${v}">${icon("check")}${l} (${c})</button>`).join("");
    el.innerHTML = list.length ? `<div class="list">${list.map((t) => `
      <button class="row click dl" data-h="${t.hash}">
        <span class="dl-sel">${icon("check")}</span>
        <div class="grow">
          <div class="title-s ellipsis">${esc(t.name)}</div>
          <div class="body-s" data-l></div>
          <div class="progress"><span data-p></span></div>
        </div>
      </button>`).join("")}</div>` : empty("download", "Nothing here");
    // Torrents that left the list (deleted, or hidden by the filter) leave the selection.
    const shown = new Set(list.map((t) => t.hash));
    for (const h of sel) if (!shown.has(h)) sel.delete(h);
    if (selecting && !sel.size && stack[stack.length - 1] === selEntry) exitSelect();
    paintSel();
  }
  for (const t of list) {
    const row = $(`.dl[data-h="${t.hash}"]`, el); if (!row) continue;
    $("[data-l]", row).textContent = dlLine(t);
    $("[data-p]", row).style.width = `${Math.round(t.progress * 100)}%`;
  }
  if (selecting) paintSelBar(); // pause/resume buttons follow the torrents' live state
}

$("#dl-chips").addEventListener("click", (e) => {
  const c = e.target.closest(".chip"); if (!c) return;
  dlFilter = c.dataset.f; dlKey = ""; renderDownloads();
});

// ------------------------------------------------------------------ multi-select
// Long-press a row (or the app bar's select button) to start; tap rows to add/remove.
// Selection mode sits on the overlay stack, so the back gesture leaves it.
export const sel = new Set();
export let selecting = false, selEntry = null;

export function enterSelect(hash) {
  if (selecting) return;
  selecting = true;
  if (hash) sel.add(hash);
  const entry = { close() { if (selEntry !== entry) return; selecting = false; selEntry = null; sel.clear(); paintSel(); } };
  pushOverlay(selEntry = entry);
  paintSel();
}
/** Leave selection mode (no-op when not in it). */
export function exitSelect() {
  if (!selecting) return;
  selecting = false;
  paintSel();
  back();
}
export function toggleSel(hash) {
  sel.has(hash) ? sel.delete(hash) : sel.add(hash);
  if (!sel.size) return exitSelect();
  paintSel();
}
export function paintSel() {
  $("#view-downloads").classList.toggle("selecting", selecting);
  $("#selbar").classList.toggle("in", selecting);
  $$("#dl-view .dl[data-h]").forEach((r) => r.classList.toggle("sel", sel.has(r.dataset.h)));
  paintSelBar();
}
export function paintSelBar() {
  const ts = [...sel].map((h) => qb.t[h]).filter(Boolean);
  $("#sel-count").textContent = `${sel.size} selected`;
  $("#sel-pause").hidden = !ts.some((t) => !isPaused(t));
  $("#sel-resume").hidden = !ts.some(isPaused);
}

$("#btn-select").onclick = () => enterSelect(null);
$("#sel-close").onclick = exitSelect;
$("#sel-all").onclick = () => {
  const rows = $$("#dl-view .dl[data-h]").map((r) => r.dataset.h);
  if (rows.every((h) => sel.has(h))) return exitSelect(); // all already selected: tap again to clear
  rows.forEach((h) => sel.add(h)); paintSel();
};
export async function selAction(run, done) {
  const hashes = [...sel].join("|");
  try { await run(hashes); snack(done); exitSelect(); qb.rid = 0; tick(); }
  catch (err) { fail(err); }
}
$("#sel-pause").onclick = () => selAction((h) => qbAction("stop", "pause", h), `Paused ${sel.size}`);
$("#sel-resume").onclick = () => selAction((h) => qbAction("start", "resume", h), `Resumed ${sel.size}`);
$("#sel-delete").onclick = async () => {
  const names = [...sel].map((h) => qb.t[h]?.name).filter(Boolean);
  const list = names.slice(0, 5).map((n) => `• ${esc(n)}`).join("<br>") + (names.length > 5 ? `<br>…and ${names.length - 5} more` : "");
  const r = await confirmDialog(`Delete ${sel.size} torrent${sel.size > 1 ? "s" : ""}?`,
    `<div style="word-break:break-word">${list}</div>`, "Delete", "Also delete downloaded files", true);
  if (r.ok) selAction((h) => qbAction("delete", null, h, [["deleteFiles", String(r.checked)]]), `Deleted ${names.length}`);
};

// Long press: 450 ms without moving. The click that follows the release is swallowed.
export let pressTimer = null, pressXY = null, swallowClick = false;
export const cancelPress = () => { clearTimeout(pressTimer); pressTimer = null; };
$("#dl-view").addEventListener("pointerdown", (e) => {
  swallowClick = false;
  const row = e.target.closest(".dl[data-h]"); if (!row) return;
  pressXY = [e.clientX, e.clientY];
  cancelPress();
  pressTimer = setTimeout(() => {
    pressTimer = null; swallowClick = true;
    navigator.vibrate?.(20);
    selecting ? toggleSel(row.dataset.h) : enterSelect(row.dataset.h);
  }, 450);
});
$("#dl-view").addEventListener("pointermove", (e) => {
  if (pressTimer && Math.hypot(e.clientX - pressXY[0], e.clientY - pressXY[1]) > 10) cancelPress();
});
["pointerup", "pointercancel", "pointerleave"].forEach((ev) => $("#dl-view").addEventListener(ev, cancelPress));
$("#dl-view").addEventListener("contextmenu", (e) => e.preventDefault());

// qBittorrent v5 renamed pause/resume to stop/start: try new, fall back to old.
export async function qbAction(newName, oldName, hash, extra = []) {
  const params = [["hashes", hash], ...extra];
  try { await call("qbit", { method: "post", path: `/api/v2/torrents/${newName}`, params }); }
  catch (e) { if (!oldName || !/404/.test(String(e))) throw e; await call("qbit", { method: "post", path: `/api/v2/torrents/${oldName}`, params }); }
}

$("#dl-view").addEventListener("click", (e) => {
  if (swallowClick) { swallowClick = false; return; }
  const row = e.target.closest(".dl[data-h]"); if (!row) return;
  if (selecting) return toggleSel(row.dataset.h);
  const t = qb.t[row.dataset.h]; if (!t) return;
  const paused = isPaused(t);
  openSheet(`
    <div class="title-m" style="word-break:break-word">${esc(t.name)}</div>
    <div class="body-s" style="margin-top:4px">${size(t.size)} · ${esc(t.category || "no category")}</div>
    <div class="btn-row" style="margin-top:20px">
      <button class="btn tonal" data-a="toggle">${icon(paused ? "play" : "pause")}${paused ? "Resume" : "Pause"}</button>
      <button class="btn outlined" data-a="delete">${icon("del")}Delete</button>
    </div>`, (el) => {
    el.onclick = async (ev) => {
      const a = ev.target.closest("[data-a]")?.dataset.a; if (!a) return;
      try {
        if (a === "toggle") {
          await (paused ? qbAction("start", "resume", t.hash) : qbAction("stop", "pause", t.hash));
          await back(); snack(paused ? "Resumed" : "Paused");
        }
        if (a === "delete") {
          await back();
          const r = await confirmDialog("Delete torrent?", esc(t.name), "Delete", "Also delete downloaded files", true);
          if (r.ok) { await qbAction("delete", null, t.hash, [["deleteFiles", String(r.checked)]]); snack("Deleted"); }
        }
        qb.rid = 0; tick();
      } catch (err) { fail(err); }
    };
  });
});
