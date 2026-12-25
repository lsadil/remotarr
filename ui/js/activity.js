import { $, $$, icon, slotIcon, esc, size, posterImg, snack, fail, empty, showError, fold, animateIn, tabSwitcher, paint, loading, pane } from "./core.js";
import { arr, kinds } from "./state.js";
import { category } from "./categories.js";
import { confirmDialog } from "./overlays.js";
import { registerView } from "./nav.js";
import { livePct } from "./live.js";
import { loadQueue } from "./media-pages.js";
const DAY = 86400000;
const SECTIONS = { upcoming: loadUpcoming, wanted: loadWanted, queue: loadQueueSection };
let section = "upcoming";

const fetchedAt = {};
function run(key, el, load, force) {
  if (!force && Date.now() - (fetchedAt[key] || 0) < 30000 && el.childElementCount && !el.querySelector(".err-actions")) return;
  fetchedAt[key] = Date.now();
  load(el);
}
function loadActivity(force = false) {
  const tabs = $("#act-tabs");
  $$("mdui-tab", tabs).forEach((t) => (t.hidden = !SECTIONS[t.value]));
  run("health", $("#act-health"), loadHealth, force);
  run(section, pane($("#act-list"), section), SECTIONS[section], force);
}
tabSwitcher($("#act-tabs"), $("#view-activity"), (v, dir) => { section = v; const p = pane($("#act-list"), v); animateIn(p, dir); run(v, p, SECTIONS[v]); });
registerView("activity", { title: "Activity", show: () => loadActivity(), refresh: () => loadActivity(true) });

const dayLabel = (d) => {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - today) / DAY);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return new Date(d).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
};
const time = (d) => new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

function statusTag(hasFile, dl, date) {
  if (hasFile) return `<span class="tag ok">Downloaded</span>`;
  if (dl) return `<span class="tag accent" data-hash="${dl.hash}" data-short>${Math.round(livePct(dl) * 100)}%</span>`;
  if (new Date(date) <= new Date()) return `<span class="tag warn">Missing</span>`;
  return `<span class="tag">${time(date)}</span>`;
}

const cats = () => kinds().map(category);
const settled = (res) => ({ err: res.find((r) => r.status === "rejected"), ok: res.map((r) => (r.status === "fulfilled" ? r.value : null)) });

async function loadUpcoming(el) {
  loading(el, "upcoming");
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const from = new Date(+start - DAY).toISOString(), to = new Date(+start + 22 * DAY).toISOString();
  const { err, ok } = settled(await Promise.allSettled(cats().map((c) => Promise.all([
    arr(c.service, "get", "/api/v3/calendar", { query: { start: from, end: to, unmonitored: false, ...c.calendar.query } }),
    loadQueue(c.service),
  ]).then(([items, q]) => items.flatMap((x) => c.calendar.entries(x, q, from, to)).map((e) => ({ ...e, cat: c.id }))))));
  const entries = ok.flat().filter(Boolean).sort((a, b) => new Date(a.date) - new Date(b.date));
  if (!entries.length) { err ? showError(el, "event", err, () => loadUpcoming(el)) : paint(el, empty("event", "Nothing coming up in the next three weeks")); return; }
  const days = [];
  for (const e of entries) {
    const label = dayLabel(e.date);
    if (days.at(-1)?.label !== label) days.push({ label, rows: [] });
    days.at(-1).rows.push(row(e, statusTag(e.hasFile, e.dl, e.date)));
  }
  paint(el, days.map((d) => `<div class="section-title">${d.label}</div><div class="list">${d.rows.join("")}</div>`).join(""));
}

const target = (e) => `data-cat="${e.cat}" data-id="${e.id}"${e.season != null ? ` data-season="${e.season}"` : ""}`;

function row(e, tag, action = "") {
  return `<div class="row click" ${target(e)}>${posterImg(e.media)}
    <div class="grow"><div class="title-m ellipsis">${esc(e.title || "")}</div><div class="body-s">${e.sub}</div>${tag ? `<div class="meta">${tag}</div>` : ""}</div>${action}</div>`;
}

$("#act-list").addEventListener("click", async (e) => {
  const act = e.target.closest("[data-act]");
  if (act) return activityAction(act);
  const r = e.target.closest(".row[data-cat]"); if (!r) return;
  category(r.dataset.cat).open(+r.dataset.id, r.dataset.season ? +r.dataset.season : null);
});

async function loadWanted(el) {
  loading(el, "wanted");
  const list = cats();
  const { err, ok } = settled(await Promise.allSettled(list.map((c) => c.wanted())));
  const groups = ok.map((g, i) => g && { ...g, cat: list[i] }).filter((g) => g?.items.length);
  if (!groups.length) { err ? showError(el, "check", err, () => loadWanted(el)) : paint(el, empty("check", "Nothing missing")); return; }
  const search = (c, body) => `<mdui-button-icon data-act="search" data-svc="${c.service}" data-body="${esc(JSON.stringify(body))}" aria-label="Search">${icon("search")}</mdui-button-icon>`;
  paint(el, `<mdui-button variant="tonal" data-act="search-all" style="margin:4px 0 8px">${slotIcon("search")}Search all missing</mdui-button>`
    + groups.map((g) => `<div class="section-title">${g.label} (${g.total})</div>
      <div class="list">${g.items.map((x) => row({ ...x, cat: g.cat.id }, "", search(g.cat, x.search))).join("")}</div>
      ${g.total > g.items.length ? `<p class="hint">Showing the ${g.items.length} most recent</p>` : ""}`).join(""));
}

async function activityAction(b) {
  try {
    if (b.dataset.act === "search") {
      await arr(b.dataset.svc, "post", "/api/v3/command", { body: JSON.parse(b.dataset.body) });
      b.disabled = true; snack("Searching");
    }
    if (b.dataset.act === "remove") {
      const problem = b.dataset.problem === "1";
      const r = await confirmDialog("Remove from queue?", esc(b.dataset.title), "Remove",
        [{ label: "Also remove it from qBittorrent", on: true }, { label: "Blocklist this release and search for another", on: problem }], true);
      if (!r.ok) return;
      await arr(b.dataset.svc, "delete", `/api/v3/queue/${b.dataset.id}`, { query: { removeFromClient: r.switches[0], blocklist: r.switches[1], skipRedownload: !r.switches[1] } });
      snack(r.switches[1] ? "Removed and blocklisted, searching again" : "Removed");
      loadActivity(true);
    }
    if (b.dataset.act === "search-all") {
      const r = await confirmDialog("Search all missing?", "Every tracker will be searched for each missing item. This can start many downloads.", "Search");
      if (!r.ok) return;
      for (const c of cats()) await arr(c.service, "post", "/api/v3/command", { body: c.searchAll });
      snack("Searching all missing");
    }
  } catch (err) { fail(err); }
}

const isProblem = (x) => x.trackedDownloadStatus === "warning" || x.trackedDownloadStatus === "error"
  || /importBlocked|failed/i.test(x.trackedDownloadState || "");
const STATES = { downloading: "Downloading", importPending: "Waiting to import", importing: "Importing", imported: "Imported", importBlocked: "Import blocked", failedPending: "Failed", failed: "Failed", paused: "Paused", queued: "Queued" };

async function loadQueueSection(el) {
  loading(el, "queue");
  const list = cats();
  const { err, ok } = settled(await Promise.allSettled(list.map((c) => arr(c.service, "get", "/api/v3/queue", { query: { pageSize: 100, ...c.queue.query } }))));
  const items = ok.flatMap((r, i) => (r?.records || []).map((x) => ({ ...x, cat: list[i] })));
  if (!items.length) { err ? showError(el, "download", err, () => loadQueueSection(el)) : paint(el, empty("download", "The queue is empty")); return; }
  const queueRow = (x) => {
    const problem = isProblem(x);
    const { media, what, id, season } = x.cat.queue.row(x);
    const msgs = (x.statusMessages || []).flatMap((m) => m.messages?.length ? m.messages : [m.title]).concat(x.errorMessage || []).filter(Boolean);
    const pct = x.size ? Math.round((1 - x.sizeleft / x.size) * 100) : 0;
    const hash = (x.downloadId || "").toLowerCase();
    const state = STATES[x.trackedDownloadState] || STATES[x.status] || x.status || "";
    const tag = problem ? `<span class="tag warn">${esc(state || "Problem")}</span>`
      : x.trackedDownloadState === "downloading" && hash ? `<span class="tag accent" data-hash="${hash}" data-short>${pct}%</span>`
      : `<span class="tag">${esc(state)}</span>`;
    return `<div class="row click" ${target({ cat: x.cat.id, id, season })} style="align-items:flex-start">
      ${posterImg(media)}
      <div class="grow"><div class="title-m ellipsis">${esc(media.title || x.title)}</div>
        <div class="body-s">${what}</div>
        <div class="body-s ellipsis" style="opacity:.8">${esc(x.title || "")}</div>
        <div class="meta">${tag}</div>
        ${problem && msgs.length ? `<div class="reasons">${msgs.slice(0, 4).map(esc).join("<br>")}</div>` : ""}</div>
      <mdui-button-icon data-act="remove" data-svc="${x.cat.service}" data-id="${x.id}" data-problem="${problem ? 1 : 0}" data-title="${esc(x.title || "")}" aria-label="Remove">${icon("del")}</mdui-button-icon>
    </div>`;
  };
  const problems = items.filter(isProblem), rest = items.filter((x) => !isProblem(x));
  paint(el, (problems.length ? `<div class="section-title">Needs attention (${problems.length})</div><div class="list">${problems.map(queueRow).join("")}</div>` : "")
    + (rest.length ? `<div class="section-title">In progress (${rest.length})</div><div class="list">${rest.map(queueRow).join("")}</div>` : ""));
}

async function loadHealth(el) {
  const svcs = [...new Set(cats().map((c) => c.service))].map((s) => [s, s[0].toUpperCase() + s.slice(1)]);
  const res = await Promise.allSettled(svcs.map(([s]) => Promise.all([arr(s, "get", "/api/v3/health"), arr(s, "get", "/api/v3/rootfolder")])));
  const issues = [], disks = new Map();
  res.forEach((r, i) => {
    const name = svcs[i][1];
    if (r.status === "rejected") return issues.push({ type: "error", source: name, message: String(r.reason) });
    const [health, roots] = r.value;
    health.forEach((h) => issues.push({ ...h, source: name }));
    roots.forEach((f) => disks.set(f.path, f));
  });
  const errors = issues.filter((x) => x.type === "error").length, warnings = issues.length - errors;
  const roots = [...disks.values()];
  const free = roots.length ? Math.min(...roots.map((f) => f.freeSpace ?? Infinity)) : null;
  const title = errors ? `${errors} error${errors > 1 ? "s" : ""}${warnings ? `, ${warnings} warning${warnings > 1 ? "s" : ""}` : ""}`
    : warnings ? `${warnings} warning${warnings > 1 ? "s" : ""}` : "All good";
  paint(el, fold(title, free != null && free !== Infinity ? `${size(free)} free` : "Server health", `${issues.map((x) => `<div class="row" style="padding:6px 0;align-items:flex-start"><span class="tag ${x.type === "error" ? "warn" : ""}">${esc(x.source)}</span>
        <div class="grow body-m">${esc(x.message)}</div></div>`).join("")}
      ${roots.map((f) => {
        const used = f.totalSpace ? 1 - f.freeSpace / f.totalSpace : 0;
        return `<div style="margin-top:10px"><div class="body-s" style="display:flex;gap:8px"><span class="grow ellipsis" style="flex:1">${esc(f.path)}</span>
          <span>${size(f.freeSpace)} free${f.totalSpace ? ` of ${size(f.totalSpace)}` : ""}</span></div>
          ${f.totalSpace ? `<mdui-linear-progress value="${used}" max="1" class="${used > 0.9 ? "full" : ""}"></mdui-linear-progress>` : ""}</div>`;
      }).join("")}`,
    { open: !!errors, lead: `<span class="status-dot ${errors ? "bad" : warnings ? "warn" : "ok"}"></span>` }));
}
