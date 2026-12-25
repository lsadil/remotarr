import { $, $$, icon, esc, size, posterImg, empty, spinner, segmented, fmtDate, snack, fail, slotIcon } from "./core.js";
import { confirmDialog } from "./overlays.js";
import { arr, has } from "./state.js";
import { openSeries, openMovie, loadQueue } from "./library.js";
import { livePct } from "./live.js";
import { registerView } from "./nav.js";

const DAY = 86400000;
const SECTIONS = { upcoming: loadUpcoming, wanted: loadWanted, queue: loadQueueSection };
let section = "upcoming";

export function loadActivity() {
  const seg = $('[data-seg="act"]');
  const shown = $$("mdui-segmented-button", seg).filter((b) => SECTIONS[b.value]);
  $$("mdui-segmented-button", seg).forEach((b) => (b.hidden = !SECTIONS[b.value]));
  seg.hidden = shown.length < 2;
  loadHealth($("#act-health"));
  SECTIONS[section]($("#act-list"));
}
segmented($('[data-seg="act"]'), (v) => { section = v; loadActivity(); });
registerView("activity", { title: "Activity", show: loadActivity });

const dayLabel = (d) => {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - today) / DAY);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return new Date(d).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
};
const time = (d) => new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const epCode = (e) => `S${String(e.seasonNumber).padStart(2, "0")}E${String(e.episodeNumber).padStart(2, "0")}`;

function statusTag(hasFile, dl, date) {
  if (hasFile) return `<span class="tag ok">Downloaded</span>`;
  if (dl) return `<span class="tag accent" data-hash="${dl.hash}" data-short>${Math.round(livePct(dl) * 100)}%</span>`;
  if (new Date(date) <= new Date()) return `<span class="tag warn">Missing</span>`;
  return `<span class="tag">${time(date)}</span>`;
}

async function loadUpcoming(el) {
  el.innerHTML = spinner();
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const from = new Date(+start - DAY).toISOString(), to = new Date(+start + 22 * DAY).toISOString();
  const jobs = [];
  if (has.sonarr()) {
    jobs.push(Promise.all([
      arr("sonarr", "get", "/api/v3/calendar", { query: { start: from, end: to, includeSeries: true, unmonitored: false } }),
      loadQueue("sonarr"),
    ]).then(([eps, q]) => eps.map((e) => ({ date: e.airDateUtc, html: row(e.series || {}, e.series?.title, `${epCode(e)} · ${esc(e.title || "TBA")}`,
      statusTag(e.hasFile, q["ep" + e.id], e.airDateUtc), `data-series="${e.seriesId}" data-season="${e.seasonNumber}"`) }))));
  }
  if (has.radarr()) {
    const kinds = [["inCinemas", "In cinemas"], ["digitalRelease", "Digital release"], ["physicalRelease", "Physical release"]];
    jobs.push(Promise.all([
      arr("radarr", "get", "/api/v3/calendar", { query: { start: from, end: to, unmonitored: false } }),
      loadQueue("radarr"),
    ]).then(([movies, q]) => movies.flatMap((m) => kinds.filter(([k]) => m[k] && m[k] >= from && m[k] <= to)
      .map(([k, label]) => ({ date: m[k], html: row(m, m.title, label, statusTag(m.hasFile, q[m.id], m[k]), `data-movie="${m.id}"`) })))));
  }
  const results = await Promise.allSettled(jobs);
  const failed = results.find((r) => r.status === "rejected");
  const entries = results.flatMap((r) => (r.status === "fulfilled" ? r.value : [])).sort((a, b) => new Date(a.date) - new Date(b.date));
  if (!entries.length) { el.innerHTML = empty("event", failed ? esc(String(failed.reason)) : "Nothing coming up in the next three weeks"); return; }
  const days = [];
  for (const e of entries) {
    const label = dayLabel(e.date);
    if (days.at(-1)?.label !== label) days.push({ label, rows: [] });
    days.at(-1).rows.push(e.html);
  }
  el.innerHTML = days.map((d) => `<div class="section-title">${d.label}</div><div class="list">${d.rows.join("")}</div>`).join("");
}

function row(item, title, sub, tag, data, action = "") {
  return `<div class="row click" ${data}>${posterImg(item)}
    <div class="grow"><div class="title-m ellipsis">${esc(title || "")}</div><div class="body-s">${sub}</div>${tag ? `<div class="meta">${tag}</div>` : ""}</div>${action}</div>`;
}

$("#act-list").addEventListener("click", async (e) => {
  const act = e.target.closest("[data-act]");
  if (act) return activityAction(act);
  const r = e.target.closest(".row[data-series], .row[data-movie]"); if (!r) return;
  if (r.dataset.movie) openMovie(+r.dataset.movie);
  else openSeries(+r.dataset.series, r.dataset.season ? +r.dataset.season : null);
});

async function loadWanted(el) {
  el.innerHTML = spinner();
  const [eps, movies] = await Promise.allSettled([
    has.sonarr() ? arr("sonarr", "get", "/api/v3/wanted/missing", { query: { page: 1, pageSize: 100, includeSeries: true, monitored: true } }) : null,
    has.radarr() ? arr("radarr", "get", "/api/v3/movie") : null,
  ]);
  const err = [eps, movies].find((r) => r.status === "rejected");
  const epList = (eps.value?.records || []).sort((a, b) => new Date(b.airDateUtc) - new Date(a.airDateUtc));
  const epTotal = eps.value?.totalRecords ?? epList.length;
  const movieList = (movies.value || []).filter((m) => m.monitored && !m.hasFile && m.isAvailable).sort((a, b) => a.title.localeCompare(b.title));
  if (!epList.length && !movieList.length) { el.innerHTML = empty("check", err ? esc(String(err.reason)) : "Nothing missing"); return; }
  const search = (data) => `<mdui-button-icon data-act="search" ${data} aria-label="Search">${icon("search")}</mdui-button-icon>`;
  el.innerHTML = `
    <mdui-button variant="tonal" data-act="search-all" style="margin:4px 0 8px">${slotIcon("search")}Search all missing</mdui-button>
    ${epList.length ? `<div class="section-title">Episodes (${epTotal})</div><div class="list">${epList.map((e) => row(e.series || {}, e.series?.title,
      `${epCode(e)} · ${esc(e.title || "TBA")} · ${fmtDate(e.airDateUtc)}`, "", `data-series="${e.seriesId}" data-season="${e.seasonNumber}"`, search(`data-ep="${e.id}"`))).join("")}</div>
      ${epTotal > epList.length ? `<p class="hint">Showing the ${epList.length} most recent</p>` : ""}` : ""}
    ${movieList.length ? `<div class="section-title">Movies (${movieList.length})</div><div class="list">${movieList.map((m) => row(m, m.title,
      `${m.year || ""}`, "", `data-movie="${m.id}"`, search(`data-mv="${m.id}"`))).join("")}</div>` : ""}`;
}

async function activityAction(b) {
  try {
    if (b.dataset.act === "search") {
      if (b.dataset.ep) await arr("sonarr", "post", "/api/v3/command", { body: { name: "EpisodeSearch", episodeIds: [+b.dataset.ep] } });
      else await arr("radarr", "post", "/api/v3/command", { body: { name: "MoviesSearch", movieIds: [+b.dataset.mv] } });
      b.disabled = true; snack("Searching");
    }
    if (b.dataset.act === "remove") {
      const problem = b.dataset.problem === "1";
      const r = await confirmDialog("Remove from queue?", esc(b.dataset.title), "Remove",
        [{ label: "Also remove it from qBittorrent", on: true }, { label: "Blocklist this release and search for another", on: problem }], true);
      if (!r.ok) return;
      await arr(b.dataset.svc, "delete", `/api/v3/queue/${b.dataset.id}`, { query: { removeFromClient: r.switches[0], blocklist: r.switches[1], skipRedownload: !r.switches[1] } });
      snack(r.switches[1] ? "Removed and blocklisted, searching again" : "Removed");
      loadActivity();
    }
    if (b.dataset.act === "search-all") {
      const r = await confirmDialog("Search all missing?", "Sonarr and Radarr will search every tracker for each missing item. This can start many downloads.", "Search");
      if (!r.ok) return;
      if (has.sonarr()) await arr("sonarr", "post", "/api/v3/command", { body: { name: "MissingEpisodeSearch", monitored: true } });
      if (has.radarr()) await arr("radarr", "post", "/api/v3/command", { body: { name: "MissingMoviesSearch" } });
      snack("Searching all missing");
    }
  } catch (err) { fail(err); }
}

const isProblem = (x) => x.trackedDownloadStatus === "warning" || x.trackedDownloadStatus === "error"
  || /importBlocked|failed/i.test(x.trackedDownloadState || "");
const STATES = { downloading: "Downloading", importPending: "Waiting to import", importing: "Importing", imported: "Imported", importBlocked: "Import blocked", failedPending: "Failed", failed: "Failed", paused: "Paused", queued: "Queued" };

async function loadQueueSection(el) {
  el.innerHTML = spinner();
  const res = await Promise.allSettled([
    has.sonarr() ? arr("sonarr", "get", "/api/v3/queue", { query: { pageSize: 100, includeSeries: true, includeEpisode: true } }) : null,
    has.radarr() ? arr("radarr", "get", "/api/v3/queue", { query: { pageSize: 100, includeMovie: true } }) : null,
  ]);
  const err = res.find((r) => r.status === "rejected");
  const items = res.flatMap((r, i) => (r.value?.records || []).map((x) => ({ ...x, svc: i ? "radarr" : "sonarr" })));
  if (!items.length) { el.innerHTML = empty("download", err ? esc(String(err.reason)) : "The queue is empty"); return; }
  const queueRow = (x) => {
    const problem = isProblem(x);
    const media = x.svc === "sonarr" ? x.series || {} : x.movie || {};
    const what = x.svc === "sonarr" ? (x.episode ? `${epCode(x.episode)} · ${esc(x.episode.title || "")}` : "") : String(media.year || "");
    const msgs = (x.statusMessages || []).flatMap((m) => m.messages?.length ? m.messages : [m.title]).concat(x.errorMessage || []).filter(Boolean);
    const pct = x.size ? Math.round((1 - x.sizeleft / x.size) * 100) : 0;
    const hash = (x.downloadId || "").toLowerCase();
    const state = STATES[x.trackedDownloadState] || STATES[x.status] || x.status || "";
    const tag = problem ? `<span class="tag warn">${esc(state || "Problem")}</span>`
      : x.trackedDownloadState === "downloading" && hash ? `<span class="tag accent" data-hash="${hash}" data-short>${pct}%</span>`
      : `<span class="tag">${esc(state)}</span>`;
    return `<div class="row click" ${x.svc === "sonarr" ? `data-series="${x.seriesId}" data-season="${x.episode?.seasonNumber ?? ""}"` : `data-movie="${x.movieId}"`} style="align-items:flex-start">
      ${posterImg(media)}
      <div class="grow"><div class="title-m ellipsis">${esc(media.title || x.title)}</div>
        <div class="body-s">${what}</div>
        <div class="body-s ellipsis" style="opacity:.8">${esc(x.title || "")}</div>
        <div class="meta">${tag}</div>
        ${problem && msgs.length ? `<div class="reasons">${msgs.slice(0, 4).map(esc).join("<br>")}</div>` : ""}</div>
      <mdui-button-icon data-act="remove" data-svc="${x.svc}" data-id="${x.id}" data-problem="${problem ? 1 : 0}" data-title="${esc(x.title || "")}" aria-label="Remove">${icon("del")}</mdui-button-icon>
    </div>`;
  };
  const problems = items.filter(isProblem), rest = items.filter((x) => !isProblem(x));
  el.innerHTML = (problems.length ? `<div class="section-title">Needs attention (${problems.length})</div><div class="list">${problems.map(queueRow).join("")}</div>` : "")
    + (rest.length ? `<div class="section-title">In progress (${rest.length})</div><div class="list">${rest.map(queueRow).join("")}</div>` : "");
}

async function loadHealth(el) {
  const svcs = [has.sonarr() && ["sonarr", "Sonarr"], has.radarr() && ["radarr", "Radarr"]].filter(Boolean);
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
  el.innerHTML = `<div class="fold ${errors ? "open" : ""}"><div class="fold-head">
      <span class="status-dot ${errors ? "bad" : warnings ? "warn" : "ok"}"></span>
      <div class="grow"><div class="title-s">${title}</div><div class="body-s">${free != null && free !== Infinity ? `${size(free)} free` : "Server health"}</div></div>
      <span class="chev">${icon("expand")}</span></div>
    <div class="fold-body">
      ${issues.map((x) => `<div class="row" style="padding:6px 0;align-items:flex-start"><span class="tag ${x.type === "error" ? "warn" : ""}">${esc(x.source)}</span>
        <div class="grow body-m">${esc(x.message)}</div></div>`).join("")}
      ${roots.map((f) => {
        const used = f.totalSpace ? 1 - f.freeSpace / f.totalSpace : 0;
        return `<div style="margin-top:10px"><div class="body-s" style="display:flex;gap:8px"><span class="grow ellipsis" style="flex:1">${esc(f.path)}</span>
          <span>${size(f.freeSpace)} free${f.totalSpace ? ` of ${size(f.totalSpace)}` : ""}</span></div>
          ${f.totalSpace ? `<mdui-linear-progress value="${used}" max="1" class="${used > 0.9 ? "full" : ""}"></mdui-linear-progress>` : ""}</div>`;
      }).join("")}
    </div></div>`;
}
$("#act-health").addEventListener("click", (e) => { if (e.target.closest(".fold-head")) e.target.closest(".fold").classList.toggle("open"); });
