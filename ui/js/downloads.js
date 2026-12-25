import { $, $$, icon, esc, size, snack, fail, empty, spinner, slotIcon } from "./core.js";
import { searchText, onSearch } from "./search.js";
import { openFilterSheet, triRow, nextTri, sortRow } from "./filter-sheet.js";
import { call, rescanJellyfin, currentView } from "./state.js";
import { stack, pushOverlay, back, openPage, confirmDialog } from "./overlays.js";
import { qb, tick, onSync } from "./live.js";
import { registerView, onLeaveView } from "./nav.js";

export const isPaused = (t) => /paused|stopped/i.test(t.state);
export const isDone = (t) => t.progress >= 1;
export const fmtEta = (s) => (s > 0 && s < 8640000) ? (s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.floor(s % 3600 / 60)).padStart(2, "0")}` : `${Math.max(1, Math.round(s / 60))} min`) : "";
export const speed = (b) => `${size(b || 0)}/s`;
export let dlKey = "";
export const redrawDownloads = () => { dlKey = ""; };
const isError = (t) => /error|missingFiles/i.test(t.state);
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
const DL_VIEW_KEY = "remotarr-dl-view";
const dlView = { sort: "added", asc: false, filters: {} };
try { Object.assign(dlView, JSON.parse(localStorage.getItem(DL_VIEW_KEY) || "{}")); } catch {}
export const dlFiltered = () => Object.values(dlView.filters).some(Boolean);

export function openDownloadsSheet() {
  openFilterSheet([
    {
      id: "filter", label: "Filter",
      render: () => DL_FILTERS.map(([k, label]) => triRow(k, label, dlView.filters[k])).join(""),
      click: (t) => { const r = t.closest("[data-tri]"); if (r) dlView.filters[r.dataset.tri] = nextTri(dlView.filters[r.dataset.tri]); },
    },
    {
      id: "sort", label: "Sort",
      render: () => Object.entries(SORTS).map(([k, s]) => sortRow(k, s.label, dlView.sort, dlView.asc)).join(""),
      click: (t) => {
        const r = t.closest("[data-sort]"); if (!r) return;
        if (dlView.sort === r.dataset.sort) dlView.asc = !dlView.asc;
        else { dlView.sort = r.dataset.sort; dlView.asc = SORTS[dlView.sort].asc; }
      },
    },
  ].map((tab) => ({ ...tab, click: (t) => { tab.click(t); localStorage.setItem(DL_VIEW_KEY, JSON.stringify(dlView)); dlKey = ""; renderDownloads(); } })));
}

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
  const alt = !!qb.server.use_alt_speed_limits;
  $("#dl-speed").textContent = `↓ ${speed(qb.server.dl_info_speed)}   ↑ ${speed(qb.server.up_info_speed)}${alt ? "   · limited" : ""}`;
  $("#dl-alt").classList.toggle("on", alt);
  const q = searchText("downloads");
  const tests = DL_FILTERS.filter(([k]) => dlView.filters[k]).map(([k, , test]) => (t) => !!test(t) === (dlView.filters[k] === 1));
  const sort = SORTS[dlView.sort] || SORTS.added;
  const list = Object.values(qb.t).filter((t) => (!q || t.name.toLowerCase().includes(q)) && tests.every((f) => f(t)))
    .sort((a, b) => (dlView.asc ? 1 : -1) * sort.cmp(a, b));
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
registerView("downloads", { title: "Downloads", show: () => { redrawDownloads(); tick(); }, search: true, select: true, filter: { open: openDownloadsSheet, active: dlFiltered } });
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
  if (qb.t[row.dataset.h]) openTorrent(row.dataset.h);
});

const PRIOS = [[0, "Skip"], [1, "Normal"], [6, "High"], [7, "Maximum"]];
const TRACKER_STATUS = ["Disabled", "Not contacted", "Working", "Updating", "Not working"];
let detail = null;

function paintDetail() {
  if (!detail) return;
  if (!document.body.contains(detail.el)) { detail = null; return; }
  const t = qb.t[detail.hash]; if (!t) return;
  $("[data-l]", detail.el).textContent = dlLine(t);
  $("[data-p]", detail.el).value = t.progress;
}

function openTorrent(hash) {
  const page = openPage(qb.t[hash].name, async (c) => {
    c.innerHTML = spinner();
    const get = (path) => call("qbit", { method: "get", path, params: [["hash", hash]] });
    let p, files, trackers;
    try { [p, files, trackers] = await Promise.all([get("/api/v2/torrents/properties"), get("/api/v2/torrents/files"), get("/api/v2/torrents/trackers")]); }
    catch (err) { c.innerHTML = empty("download", esc(String(err))); return; }
    const t = qb.t[hash] || {}, paused = isPaused(t);
    const prio = (v) => PRIOS.some(([n]) => n === v) ? PRIOS : [...PRIOS, [v, `Priority ${v}`]];
    const real = trackers.filter((x) => !String(x.url).startsWith("** ["));
    const top = files[0]?.name.split("/")[0] + "/";
    const cut = files.length > 1 && files.every((f) => f.name.startsWith(top)) ? top.length : 0;
    const list = files.map((f, i) => ({ ...f, id: f.index ?? i, label: f.name.slice(cut) }))
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
    c.innerHTML = `
      <div class="title-m" style="word-break:break-word">${esc(t.name)}</div>
      <div class="body-s" data-l style="margin-top:4px">${esc(dlLine(t))}</div>
      <mdui-linear-progress data-p max="1" value="${t.progress || 0}"></mdui-linear-progress>
      <div class="meta">
        <span class="tag">${size(p.total_size)}</span>
        <span class="tag">Ratio ${Number(p.share_ratio || 0).toFixed(2)}</span>
        <span class="tag">Seeds ${p.seeds ?? 0} (${p.seeds_total ?? "?"})</span>
        <span class="tag">Peers ${p.peers ?? 0} (${p.peers_total ?? "?"})</span>
        ${t.category ? `<span class="tag">${esc(t.category)}</span>` : ""}
      </div>
      <div class="btn-row" style="margin-top:16px">
        <mdui-button variant="tonal" data-a="toggle">${icon(paused ? "play" : "pause")}${paused ? "Resume" : "Pause"}</mdui-button>
        <mdui-button variant="outlined" data-a="recheck">Recheck</mdui-button>
        <mdui-button variant="outlined" data-a="reannounce">Reannounce</mdui-button>
        <mdui-button variant="outlined" data-a="delete">${slotIcon("del")}Delete</mdui-button>
      </div>
      <div class="section-title">Files (${files.length})</div>
      <div class="list">${list.slice(0, 300).map((f) => `<div class="row" style="padding:8px 0">
        <div class="grow"><div class="body-m" style="word-break:break-word">${esc(f.label)}</div>
          <div class="body-s">${size(f.size)} · ${Math.round(f.progress * 100)}%</div></div>
        <mdui-select class="mini-select" variant="outlined" data-file="${f.id}" value="${f.priority}">${prio(f.priority).map(([n, l]) => `<mdui-menu-item value="${n}">${l}</mdui-menu-item>`).join("")}</mdui-select>
      </div>`).join("")}</div>
      ${files.length > 300 ? `<p class="hint">${files.length - 300} more files not shown</p>` : ""}
      <div class="section-title">Trackers</div>
      ${real.length ? `<div class="list">${real.map((x) => `<div class="row" style="padding:8px 0"><div class="grow">
        <div class="body-m ellipsis">${esc(x.url)}</div>
        <div class="body-s">${TRACKER_STATUS[x.status] ?? x.status}${x.msg ? " · " + esc(x.msg) : ""} · ${x.num_seeds ?? 0} seeds</div></div></div>`).join("")}</div>` : `<p class="body-s">No trackers</p>`}
      <div class="section-title">Location</div>
      <p class="body-s" style="word-break:break-all;margin:0">${esc(p.save_path)}</p>`;
    detail = { hash, el: c };
    c.onchange = async (e) => {
      const s = e.target.closest("[data-file]"); if (!s) return;
      try { await call("qbit", { method: "post", path: "/api/v2/torrents/filePrio", params: [["hash", hash], ["id", s.dataset.file], ["priority", s.value]] }); snack("Priority set"); }
      catch (err) { fail(err); page.refresh(); }
    };
    c.onclick = async (e) => {
      const a = e.target.closest("[data-a]")?.dataset.a; if (!a) return;
      try {
        if (a === "toggle") { await (paused ? qbAction("start", "resume", hash) : qbAction("stop", "pause", hash)); snack(paused ? "Resumed" : "Paused"); }
        if (a === "recheck") { await qbAction("recheck", null, hash); snack("Rechecking"); }
        if (a === "reannounce") { await qbAction("reannounce", null, hash); snack("Reannounced"); }
        if (a === "delete") {
          const r = await confirmDialog("Delete torrent?", esc(t.name), "Delete", "Also delete downloaded files", true);
          if (!r.ok) return;
          await qbAction("delete", null, hash, [["deleteFiles", String(r.checked)]]);
          if (r.checked) rescanJellyfin();
          snack("Deleted"); qb.rid = 0; tick(); return back();
        }
        qb.rid = 0; await tick(); page.refresh();
      } catch (err) { fail(err); }
    };
  }, `<mdui-button-icon data-a="refresh" aria-label="Refresh">${icon("refresh")}</mdui-button-icon>`);
  $("[data-a=refresh]", page.el).onclick = () => page.refresh();
}
