import { $, icon, slotIcon, esc, posterImg, size, snack, fail, spinner, showError } from "./core.js";
import { call, rescanJellyfin } from "./state.js";
import { back, openPage, confirmDialog } from "./overlays.js";
import { matchOf } from "./matches.js";
import { category } from "./categories.js";
import { qb, tick } from "./live.js";
import { isPaused, dlLine, qbAction } from "./qbit.js";
const PRIOS = [[0, "Skip"], [1, "Normal"], [6, "High"], [7, "Maximum"]];
const TRACKER_STATUS = ["Disabled", "Not contacted", "Working", "Updating", "Not working"];
let detail = null;

export function paintDetail() {
  if (!detail) return;
  if (!document.body.contains(detail.el)) { detail = null; return; }
  const t = qb.t[detail.hash]; if (!t) return;
  $("[data-l]", detail.el).textContent = dlLine(t);
  $("[data-p]", detail.el).value = t.progress;
}

export function openTorrent(hash) {
  const match = matchOf(hash);
  const page = openPage(match?.title || qb.t[hash].name, async (c) => {
    c.innerHTML = spinner();
    const get = (path) => call("qbit", { method: "get", path, params: [["hash", hash]] });
    let p, files, trackers;
    try { [p, files, trackers] = await Promise.all([get("/api/v2/torrents/properties"), get("/api/v2/torrents/files"), get("/api/v2/torrents/trackers")]); }
    catch (err) { showError(c, "download", err, () => page.refresh(), { settings: false }); return; }
    const t = qb.t[hash] || {}, paused = isPaused(t);
    const prio = (v) => PRIOS.some(([n]) => n === v) ? PRIOS : [...PRIOS, [v, `Priority ${v}`]];
    const real = trackers.filter((x) => !String(x.url).startsWith("** ["));
    const top = files[0]?.name.split("/")[0] + "/";
    const cut = files.length > 1 && files.every((f) => f.name.startsWith(top)) ? top.length : 0;
    const list = files.map((f, i) => ({ ...f, id: f.index ?? i, label: f.name.slice(cut) }))
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
    c.innerHTML = `
      ${match ? `<div class="row click to-title" data-a="title">${posterImg(match.item, "poster sm")}<div class="grow"><div class="title-m">${esc(match.item.title)}</div>
        <div class="body-s">See it in your library</div></div>${icon("next")}</div>` : ""}
      <div class="title-s" style="word-break:break-word">${esc(t.name)}</div>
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
        <mdui-button variant="tonal" data-a="toggle">${slotIcon(paused ? "play" : "pause")}${paused ? "Resume" : "Pause"}</mdui-button>
        <mdui-button variant="outlined" data-a="recheck">Recheck</mdui-button>
        <mdui-button variant="outlined" data-a="reannounce">Reannounce</mdui-button>
        <mdui-button variant="outlined" class="destructive" data-a="delete">${slotIcon("del")}Delete</mdui-button>
      </div>
      <div class="section-title">Files (${files.length})</div>
      <div class="list files">${list.slice(0, 300).map((f) => `<div class="row">
        <div class="grow"><div class="body-m" style="word-break:break-word">${esc(f.label)}</div>
          <div class="body-s">${size(f.size)} · ${Math.round(f.progress * 100)}%</div></div>
        <mdui-select class="mini-select" variant="outlined" data-file="${f.id}" value="${f.priority}">${slotIcon("expand", "end-icon")}${prio(f.priority).map(([n, l]) => `<mdui-menu-item value="${n}">${l}</mdui-menu-item>`).join("")}</mdui-select>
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
      if (a === "title") return category(match.kind).open(match.item.id);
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
