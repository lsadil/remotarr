import { $, $$, icon, esc, size, snack, fail, empty } from "./core.js";
import { call, rescanJellyfin, currentView } from "./state.js";
import { stack, pushOverlay, back, confirmDialog } from "./overlays.js";
import { registerView, onLeaveView } from "./nav.js";
import { onSearch, searchText } from "./search.js";
import { openFilterSheet, viewState, triFilter, isFiltered, sorter, filterTab, sortTab } from "./filter-sheet.js";
import { qb, onSync, tick } from "./live.js";
import { isPaused, isDone, speed, isError, dlLine, qbAction } from "./qbit.js";
import { paintDetail, openTorrent } from "./torrent-page.js";
export let dlKey = "";
export const redrawDownloads = () => { dlKey = ""; };
const SORTS = {
  added: { label: "Date added", asc: false, cmp: (a, b) => (a.added_on || 0) - (b.added_on || 0) },
  progress: { label: "Progress", asc: true, cmp: (a, b) => a.progress - b.progress },
  speed: { label: "Speed", asc: false, cmp: (a, b) => (a.dlspeed + a.upspeed) - (b.dlspeed + b.upspeed) },
  size: { label: "Size", asc: false, cmp: (a, b) => (a.size || 0) - (b.size || 0) },
  name: { label: "Name", asc: true, cmp: (a, b) => a.name.localeCompare(b.name) },
};
const DL_FILTERS = [
  ["downloading", "Downloading", (t) => !isDone(t) && !isPaused(t) && !isError(t)],
  ["completed", "Completed", isDone],
  ["paused", "Paused", isPaused],
  ["errored", "Errored", isError],
];
const dlView = viewState("remotarr-dl-view", { sort: "added", asc: false, filters: {} });
export const dlFiltered = () => isFiltered(dlView.filters);

export function openDownloadsSheet() {
  openFilterSheet([filterTab(() => DL_FILTERS, () => dlView.filters), sortTab(() => SORTS, dlView)],
    () => { dlView.save(); dlKey = ""; renderDownloads(); });
}

export function renderDownloads() {
  const el = $("#dl-view");
  if (qb.err && !Object.keys(qb.t).length) { el.innerHTML = empty("download", esc(qb.err)); dlKey = ""; return; }
  const alt = !!qb.server.use_alt_speed_limits;
  $("#dl-speed").textContent = `↓ ${speed(qb.server.dl_info_speed)}   ↑ ${speed(qb.server.up_info_speed)}${alt ? "   · limited" : ""}`;
  $("#dl-alt").classList.toggle("on", alt);
  const q = searchText("downloads");
  const passes = triFilter(DL_FILTERS, dlView.filters);
  const list = Object.values(qb.t).filter((t) => (!q || t.name.toLowerCase().includes(q)) && passes(t)).sort(sorter(SORTS, dlView, "added"));
  $("#btn-filter").classList.toggle("on", dlFiltered());
  const key = list.map((t) => t.hash).join(",");
  if (key !== dlKey) {
    dlKey = key;
    el.innerHTML = list.length ? `<div class="list">${list.map((t) => `
      <div class="row click dl" data-h="${t.hash}">
        <span class="dl-sel">${icon("check")}</span>
        <div class="grow">
          <div class="title-s ellipsis">${esc(t.name)}</div>
          <div class="body-s" data-l></div>
          <mdui-linear-progress data-p max="1"></mdui-linear-progress>
        </div>
      </div>`).join("")}</div>` : empty("download", dlFiltered() || q ? "No match" : "Nothing here");
    const shown = new Set(list.map((t) => t.hash));
    for (const h of sel) if (!shown.has(h)) sel.delete(h);
    if (selecting && !sel.size && stack[stack.length - 1] === selEntry) exitSelect();
    paintSel();
  }
  for (const t of list) {
    const row = $(`.dl[data-h="${t.hash}"]`, el); if (!row) continue;
    $("[data-l]", row).textContent = dlLine(t);
    $("[data-p]", row).value = t.progress;
  }
  if (selecting) paintSelBar();
  paintDetail();
}

async function qbControl(run, done) {
  try { await run(); snack(done); qb.rid = 0; tick(); } catch (err) { fail(err); }
}
$("#dl-alt").onclick = () => qbControl(() => call("qbit", { method: "post", path: "/api/v2/transfer/toggleSpeedLimitsMode" }),
  qb.server.use_alt_speed_limits ? "Full speed" : "Alternative speed limits on");
$("#dl-pause-all").onclick = () => qbControl(() => qbAction("stop", "pause", "all"), "Paused all");
$("#dl-resume-all").onclick = () => qbControl(() => qbAction("start", "resume", "all"), "Resumed all");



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
  $("#selbar").hidden = !selecting;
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
registerView("downloads", { title: "Downloads", show: () => { redrawDownloads(); tick(); }, search: true, select: true, fab: true, filter: { open: openDownloadsSheet, active: dlFiltered } });
onLeaveView((v) => { if (v !== "downloads") exitSelect(); });
onSync(() => { if (currentView === "downloads") renderDownloads(); });
onSearch("downloads", { placeholder: () => "Search downloads", input: () => { redrawDownloads(); renderDownloads(); } });
$("#sel-close").onclick = exitSelect;
$("#sel-all").onclick = () => {
  const rows = $$("#dl-view .dl[data-h]").map((r) => r.dataset.h);
  if (rows.every((h) => sel.has(h))) return exitSelect();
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
  if (!r.ok) return;
  await selAction((h) => qbAction("delete", null, h, [["deleteFiles", String(r.checked)]]), `Deleted ${names.length}`);
  if (r.checked) rescanJellyfin();
};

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


$("#dl-view").addEventListener("click", (e) => {
  if (swallowClick) { swallowClick = false; return; }
  const row = e.target.closest(".dl[data-h]"); if (!row) return;
  if (selecting) return toggleSel(row.dataset.h);
  if (qb.t[row.dataset.h]) openTorrent(row.dataset.h);
});

