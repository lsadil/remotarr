import { $, $$, icon, esc, size, posterImg, fmtDate, isFuture, snack, fail, spinner, empty, segmented, setSeg, slotIcon, limitSegments } from "./core.js";
import { searchText, onSearch } from "./search.js";
import { openFilterSheet, triRow, checkRow, nextTri, sortRow, choiceChips, sheetLabel } from "./filter-sheet.js";
import { settings, arr, svcOf, rescanJellyfin, kinds, currentView } from "./state.js";
import { back, openPage, confirmDialog } from "./overlays.js";
import { registerView } from "./nav.js";
import { openReleases } from "./releases.js";
import { livePct } from "./live.js";

export let libKind = "shows";
export let libItems = [];
export let queueMap = {}; // seriesId/movieId/"ep"+episodeId -> {p: 0..1, hash}

export async function loadQueue(service) {
  try {
    const q = await arr(service, "get", "/api/v3/queue", { query: { pageSize: 200 } });
    const map = {};
    for (const r of q.records || []) {
      const id = service === "sonarr" ? r.seriesId : r.movieId;
      const e = { p: r.size ? 1 - r.sizeleft / r.size : 0, hash: (r.downloadId || "").toLowerCase() };
      if (id != null && (!map[id] || e.p > map[id].p)) map[id] = e;
      if (r.episodeId != null) map["ep" + r.episodeId] = e;
    }
    return map;
  } catch { return {}; }
}

export async function loadLibrary() {
  const list = $("#lib-list");
  if (!kinds().length) {
    list.innerHTML = empty("settings", `Set up Sonarr or Radarr in Settings to see your library.<br><br><mdui-button variant="tonal" onclick="openSettings()">Open settings</mdui-button>`);
    return;
  }
  const kind = libKind, service = svcOf(kind), shown = libCache[kind];
  if (shown) { libItems = shown.items; queueMap = shown.queue; renderLibrary(); }
  else list.innerHTML = spinner();
  try {
    const [items, q] = await Promise.all([
      arr(service, "get", kind === "shows" ? "/api/v3/series" : "/api/v3/movie"),
      loadQueue(service),
    ]);
    const fresh = { items: items.map(slimItem).sort((a, b) => (a.sortTitle || a.title).localeCompare(b.sortTitle || b.title)), queue: q };
    const changed = JSON.stringify(fresh) !== JSON.stringify(shown);
    libCache[kind] = fresh;
    if (!changed) return;
    saveLibCache();
    if (kind !== libKind) return;
    libItems = fresh.items; queueMap = fresh.queue;
    renderLibrary();
  } catch (e) {
    if (shown) return fail(e);
    list.innerHTML = empty("settings", esc(String(e)) + `<br><br><mdui-button variant="tonal" onclick="openSettings()">Open settings</mdui-button>`);
  }
}

export const LIB_KEY = "remotarr-library";
export let libCache = {};
try { libCache = JSON.parse(localStorage.getItem(LIB_KEY) || "{}"); } catch {}
export const saveLibCache = () => { try { localStorage.setItem(LIB_KEY, JSON.stringify(libCache)); } catch {} };
export const clearLibCache = () => { libCache = {}; localStorage.removeItem(LIB_KEY); };
export const slimItem = (i) => ({
  id: i.id, title: i.title, sortTitle: i.sortTitle, year: i.year, status: i.status, monitored: i.monitored,
  statistics: i.statistics && { episodeFileCount: i.statistics.episodeFileCount, episodeCount: i.statistics.episodeCount, sizeOnDisk: i.statistics.sizeOnDisk },
  images: (i.images || []).filter((x) => x.coverType === "poster").map((x) => ({ coverType: x.coverType, remoteUrl: x.remoteUrl })),
  hasFile: i.hasFile, sizeOnDisk: i.sizeOnDisk, movieFile: i.movieFile && { quality: i.movieFile.quality },
  digitalRelease: i.digitalRelease, physicalRelease: i.physicalRelease, inCinemas: i.inCinemas, added: i.added,
});

const sizeOf = (i) => i.statistics?.sizeOnDisk ?? i.sizeOnDisk ?? 0;
const missingOf = (i) => Math.max(0, (i.statistics?.episodeCount ?? 0) - (i.statistics?.episodeFileCount ?? 0));
const released = (i) => !isFuture(i.digitalRelease || i.physicalRelease || i.inCinemas);
const LIB_SORTS = {
  az: { label: "Alphabetically", asc: true, cmp: (a, b) => (a.sortTitle || a.title).localeCompare(b.sortTitle || b.title) },
  added: { label: "Date added", asc: false, cmp: (a, b) => new Date(a.added || 0) - new Date(b.added || 0) },
  size: { label: "Size on disk", asc: false, cmp: (a, b) => sizeOf(a) - sizeOf(b) },
  year: { label: "Year", asc: false, cmp: (a, b) => (a.year || 0) - (b.year || 0) },
  missing: { label: "Missing episodes", asc: false, cmp: (a, b) => missingOf(a) - missingOf(b), shows: true },
};
const LIB_FILTERS = {
  shows: [
    ["missing", "Missing episodes", (i) => missingOf(i) > 0],
    ["downloading", "Downloading", (i) => !!queueMap[i.id]],
    ["monitored", "Monitored", (i) => i.monitored],
    ["continuing", "Continuing", (i) => i.status === "continuing"],
  ],
  movies: [
    ["downloaded", "Downloaded", (i) => i.hasFile],
    ["downloading", "Downloading", (i) => !!queueMap[i.id]],
    ["monitored", "Monitored", (i) => i.monitored],
    ["released", "Released", released],
  ],
};
const DISPLAYS = [["compact", "Compact grid"], ["comfortable", "Comfortable grid"], ["list", "List"]];
const VIEW_KEY = "remotarr-lib-view";
const libView = { sort: "az", asc: true, display: "list", badges: true, filters: { shows: {}, movies: {} } };
try { Object.assign(libView, JSON.parse(localStorage.getItem(VIEW_KEY) || "{}")); } catch {}
const saveLibView = () => localStorage.setItem(VIEW_KEY, JSON.stringify(libView));
export const libFiltered = () => Object.values(libView.filters[libKind] || {}).some(Boolean);

export function openLibrarySheet() {
  const filters = libView.filters[libKind] ||= {};
  openFilterSheet([
    {
      id: "filter", label: "Filter",
      render: () => LIB_FILTERS[libKind].map(([k, label]) => triRow(k, label, filters[k])).join(""),
      click: (t) => { const r = t.closest("[data-tri]"); if (r) filters[r.dataset.tri] = nextTri(filters[r.dataset.tri]); },
    },
    {
      id: "sort", label: "Sort",
      render: () => Object.entries(LIB_SORTS).filter(([, s]) => !s.shows || libKind === "shows")
        .map(([k, s]) => sortRow(k, s.label, libView.sort, libView.asc)).join(""),
      click: (t) => {
        const r = t.closest("[data-sort]"); if (!r) return;
        if (libView.sort === r.dataset.sort) libView.asc = !libView.asc;
        else { libView.sort = r.dataset.sort; libView.asc = LIB_SORTS[libView.sort].asc; }
      },
    },
    {
      id: "display", label: "Display",
      render: () => sheetLabel("Display mode") + choiceChips("display", DISPLAYS, libView.display)
        + sheetLabel("Badges") + checkRow("badges", libKind === "shows" ? "Missing episodes and downloads" : "Downloads", libView.badges),
      click: (t) => {
        const c = t.closest("[data-choice]"); if (c) libView.display = c.dataset.v;
        if (t.closest("[data-check]")) libView.badges = !libView.badges;
      },
    },
  ].map((tab) => ({ ...tab, click: (t) => { tab.click(t); saveLibView(); renderLibrary(); } })));
}

function libRow(i) {
  const dl = queueMap[i.id];
  let line, pct, tags = "";
  if (libKind === "shows") {
    const s = i.statistics || {};
    const have = s.episodeFileCount ?? 0, total = s.episodeCount ?? 0;
    pct = total ? have / total : 0;
    line = `${have}/${total} episodes · ${size(s.sizeOnDisk)}`;
    if (i.status === "continuing") tags += `<span class="tag">Continuing</span>`;
  } else {
    pct = i.hasFile ? 1 : 0;
    line = i.hasFile ? `${size(i.sizeOnDisk)} · ${esc(i.movieFile?.quality?.quality?.name || "")}` : (released(i) ? "Missing" : "Not released");
  }
  if (dl) tags += `<span class="tag accent">${icon("download")} <span data-hash="${dl.hash}">Downloading ${Math.round(livePct(dl) * 100)}%</span></span>`;
  if (!i.monitored) tags += `<span class="tag">Unmonitored</span>`;
  return `<div class="row click" data-id="${i.id}">
    ${posterImg(i)}
    <div class="grow"><div class="title-m ellipsis">${esc(i.title)}</div>
      <div class="body-s">${i.year || ""} · ${line}</div>
      ${tags ? `<div class="meta">${tags}</div>` : ""}
      <mdui-linear-progress value="${pct}" max="1"></mdui-linear-progress></div>
  </div>`;
}

function libTile(i) {
  const dl = queueMap[i.id], missing = libKind === "shows" ? missingOf(i) : 0;
  const badges = !libView.badges ? "" : (missing ? `<span class="badge">${missing}</span>` : "")
    + (dl ? `<span class="badge alt" data-hash="${dl.hash}" data-short>${Math.round(livePct(dl) * 100)}%</span>` : "");
  return `<div class="tile ${libView.display}" data-id="${i.id}">${posterImg(i, "cover-img")}
    ${badges ? `<div class="badges">${badges}</div>` : ""}<div class="t-title">${esc(i.title)}</div></div>`;
}

export function renderLibrary() {
  const f = searchText("library");
  const filters = libView.filters[libKind] || {};
  const tests = LIB_FILTERS[libKind].filter(([k]) => filters[k]).map(([k, , test]) => (i) => !!test(i) === (filters[k] === 1));
  const sort = (libKind === "shows" || !LIB_SORTS[libView.sort]?.shows) && LIB_SORTS[libView.sort] || LIB_SORTS.az;
  const items = libItems.filter((i) => (!f || i.title.toLowerCase().includes(f)) && tests.every((t) => t(i)))
    .sort((a, b) => (libView.asc ? 1 : -1) * sort.cmp(a, b));
  if (currentView === "library") $("#btn-filter").classList.toggle("on", libFiltered());
  if (!items.length) { $("#lib-list").innerHTML = empty(libKind === "shows" ? "tv" : "movie", f || libFiltered() ? "No match" : "Nothing here yet. Add something in Discover."); return; }
  $("#lib-list").innerHTML = libView.display === "list"
    ? `<div class="list">${items.map(libRow).join("")}</div>`
    : `<div class="lib-grid">${items.map(libTile).join("")}</div>`;
  $$(".tag svg", $("#lib-list")).forEach((s) => s.setAttribute("style", "width:14px;height:14px;margin-right:4px"));
}
segmented($('[data-seg="lib"]'), (v) => { libKind = v; loadLibrary(); });
function libraryUseKinds(k) {
  limitSegments($('[data-seg="lib"]'), k);
  if (k.length && !k.includes(libKind)) { libKind = k[0]; setSeg($('[data-seg="lib"]'), libKind); }
}
registerView("library", { title: "Library", show: loadLibrary, services: libraryUseKinds, search: true, filter: { open: openLibrarySheet, active: libFiltered } });
onSearch("library", { placeholder: () => "Search your library", input: renderLibrary });
$("#lib-list").addEventListener("click", (e) => {
  const r = e.target.closest("[data-id]"); if (!r) return;
  libKind === "shows" ? openSeries(+r.dataset.id) : openMovie(+r.dataset.id);
});

export function openSeries(id, openSeason = null) {
  const openSeasons = new Set(openSeason != null ? [openSeason] : []);
  const page = openPage("", async (c) => {
    try {
      const [s, eps, q] = await Promise.all([
        arr("sonarr", "get", `/api/v3/series/${id}`),
        arr("sonarr", "get", "/api/v3/episode", { query: { seriesId: id, includeEpisodeFile: true } }),
        loadQueue("sonarr"),
      ]);
      $("mdui-top-app-bar-title", page.el).textContent = s.title;
      const st = s.statistics || {};
      const seasons = [...s.seasons].sort((a, b) => b.seasonNumber - a.seasonNumber);
      if (!openSeasons.size && seasons[0]) openSeasons.add(seasons.find((x) => x.seasonNumber > 0)?.seasonNumber ?? seasons[0].seasonNumber);
      c.innerHTML = `
        <div class="hero">${posterImg(s, "poster lg")}
          <div class="grow"><div class="title-l">${esc(s.title)}</div>
            <div class="body-s">${s.year || ""} · ${esc(s.network || "")} · ${esc(s.status || "")}</div>
            <div class="meta"><span class="tag">${st.episodeFileCount ?? 0}/${st.episodeCount ?? 0} episodes</span><span class="tag">${size(st.sizeOnDisk)}</span></div>
            <label class="switch-row"><span class="grow label-l">Monitored</span>
              <mdui-switch data-a="mon-series" ${s.monitored ? "checked" : ""}></mdui-switch></label>
          </div></div>
        <div class="btn-row"><mdui-button variant="tonal" data-a="search-all">${slotIcon("search")}Search missing</mdui-button>
          <mdui-button variant="outlined" data-a="delete-series">${slotIcon("del")}Delete</mdui-button></div>
        <p class="overview">${esc(s.overview || "")}</p>
        <div class="section-title">Seasons</div>
        ${seasons.map((se) => seasonHtml(se, eps.filter((e) => e.seasonNumber === se.seasonNumber), q, openSeasons.has(se.seasonNumber))).join("")}`;

      c.onclick = async (e) => {
        const t = e.target.closest("[data-a]"); if (!t) return;
        const a = t.dataset.a, sn = t.dataset.season != null ? +t.dataset.season : null, eid = t.dataset.ep ? +t.dataset.ep : null;
        try {
          if (a === "toggle-season") { t.closest(".season").classList.toggle("open"); openSeasons.has(sn) ? openSeasons.delete(sn) : openSeasons.add(sn); return; }
          if (a === "search-all") { await arr("sonarr", "post", "/api/v3/command", { body: { name: "SeriesSearch", seriesId: id } }); snack("Searching all missing episodes"); }
          if (a === "search-season") { await arr("sonarr", "post", "/api/v3/command", { body: { name: "SeasonSearch", seriesId: id, seasonNumber: sn } }); snack(`Searching season ${sn}`); }
          if (a === "pick-season") openReleases("sonarr", { seriesId: id, seasonNumber: sn }, `${s.title} · Season ${sn}`, null, page, eps.filter((x) => x.seasonNumber === sn).length);
          if (a === "search-ep") { await arr("sonarr", "post", "/api/v3/command", { body: { name: "EpisodeSearch", episodeIds: [eid] } }); snack("Searching episode"); }
          if (a === "pick-ep") { const ep = eps.find((x) => x.id === eid); openReleases("sonarr", { episodeId: eid }, `${s.title} · S${String(ep.seasonNumber).padStart(2, "0")}E${String(ep.episodeNumber).padStart(2, "0")}`, null, page); }
          if (a === "mon-ep") {
            const ep = eps.find((x) => x.id === eid);
            await arr("sonarr", "put", "/api/v3/episode/monitor", { body: { episodeIds: [eid], monitored: !ep.monitored } });
            page.refresh();
          }
          if (a === "del-file") {
            const ep = eps.find((x) => x.id === eid);
            const r = await confirmDialog("Delete file?", `Episode ${ep.episodeNumber} "${esc(ep.title)}" will be deleted from disk.`, "Delete",
              [{ label: "Stop monitoring it (or Sonarr downloads it again)", on: ep.monitored }], true);
            if (r.ok) {
              await arr("sonarr", "delete", `/api/v3/episodefile/${ep.episodeFileId}`);
              if (r.checked) await arr("sonarr", "put", "/api/v3/episode/monitor", { body: { episodeIds: [eid], monitored: false } });
              rescanJellyfin();
              snack(r.checked ? "File deleted, episode unmonitored" : "File deleted"); page.refresh();
            }
          }
          if (a === "delete-series") {
            const r = await confirmDialog(`Delete ${s.title}?`, "It will be removed from Sonarr.", "Delete",
              ["Also delete files from disk", { label: "Keep import lists from adding it back", on: true }], true);
            if (r.ok) {
              await arr("sonarr", "delete", `/api/v3/series/${id}`, { query: { deleteFiles: r.switches[0], addImportListExclusion: r.switches[1] } });
              if (r.switches[0]) rescanJellyfin();
              snack("Show deleted"); await back(); loadLibrary();
            }
          }
        } catch (err) { fail(err); }
      };
      c.onchange = async (e) => {
        const t = e.target.closest("[data-a]"); if (!t) return;
        try {
          if (t.dataset.a === "mon-series") s.monitored = t.checked;
          if (t.dataset.a === "mon-season") s.seasons.find((x) => x.seasonNumber === +t.dataset.season).monitored = t.checked;
          await arr("sonarr", "put", `/api/v3/series/${id}`, { body: s });
          snack(t.checked ? "Monitored" : "Unmonitored");
        } catch (err) { t.checked = !t.checked; fail(err); }
      };
    } catch (e) { c.innerHTML = empty("tv", esc(String(e))); }
  });
  return page;
}

export function seasonHtml(se, eps, q, open) {
  const st = se.statistics || {};
  const name = se.seasonNumber === 0 ? "Specials" : `Season ${se.seasonNumber}`;
  eps.sort((a, b) => b.episodeNumber - a.episodeNumber);
  return `<div class="season ${open ? "open" : ""}">
    <div class="season-head">
      <div class="grow" data-a="toggle-season" data-season="${se.seasonNumber}">
        <div class="title-m">${name}</div>
        <div class="body-s">${st.episodeFileCount ?? 0}/${st.totalEpisodeCount ?? eps.length} episodes · ${size(st.sizeOnDisk)}</div></div>
      <mdui-switch data-a="mon-season" data-season="${se.seasonNumber}" ${se.monitored ? "checked" : ""}></mdui-switch>
      <mdui-button-icon class="chev" data-a="toggle-season" data-season="${se.seasonNumber}">${icon("expand")}</mdui-button-icon>
    </div>
    <div class="season-body">
      <div class="btn-row" style="padding:0 8px 8px">
        <mdui-button variant="tonal" data-a="search-season" data-season="${se.seasonNumber}">${slotIcon("search")}Auto search</mdui-button>
        <mdui-button variant="outlined" data-a="pick-season" data-season="${se.seasonNumber}">${slotIcon("list")}Pick release</mdui-button></div>
      ${eps.map((ep) => {
        const dl = q["ep" + ep.id];
        let tag;
        if (dl) tag = `<span class="tag accent" data-hash="${dl.hash}" data-short>${Math.round(livePct(dl) * 100)}%</span>`;
        else if (ep.hasFile) tag = `<span class="tag ok">${icon("check").replace('class="i"', 'class="i" style="width:14px;height:14px;margin-right:2px"')}${esc(ep.episodeFile?.quality?.quality?.name || "On disk")}</span>`;
        else if (isFuture(ep.airDateUtc) || !ep.airDateUtc) tag = `<span class="tag">Upcoming</span>`;
        else tag = ep.monitored ? `<span class="tag warn">Missing</span>` : `<span class="tag">Not monitored</span>`;
        return `<div class="ep"><div class="num">${ep.episodeNumber}</div>
          <div class="grow"><div class="ellipsis">${esc(ep.title || "TBA")}</div><div class="meta">${tag}<span class="body-s">${ep.airDateUtc ? fmtDate(ep.airDateUtc) : ""}</span></div></div>
          <mdui-button-icon class="${ep.monitored ? "on" : ""}" data-a="mon-ep" data-ep="${ep.id}">${icon(ep.monitored ? "bookmark" : "bookmarkOff")}</mdui-button-icon>
          ${ep.hasFile ? `<mdui-button-icon data-a="del-file" data-ep="${ep.id}" aria-label="Delete file">${icon("del")}</mdui-button-icon>`
                       : `<mdui-button-icon data-a="search-ep" data-ep="${ep.id}" aria-label="Search">${icon("search")}</mdui-button-icon>`}
          <mdui-button-icon data-a="pick-ep" data-ep="${ep.id}" aria-label="Pick release">${icon("list")}</mdui-button-icon>
        </div>`;
      }).join("")}
    </div></div>`;
}

export function openMovie(id) {
  const page = openPage("", async (c) => {
    try {
      const [m, q] = await Promise.all([arr("radarr", "get", `/api/v3/movie/${id}`), loadQueue("radarr")]);
      $("mdui-top-app-bar-title", page.el).textContent = m.title;
      const dl = q[id];
      const status = dl ? `<span class="tag accent" data-hash="${dl.hash}">Downloading ${Math.round(livePct(dl) * 100)}%</span>`
        : m.hasFile ? `<span class="tag ok">On disk</span>`
        : isFuture(m.digitalRelease || m.physicalRelease) ? `<span class="tag">Not released</span>` : `<span class="tag warn">Missing</span>`;
      const f = m.movieFile;
      c.innerHTML = `
        <div class="hero">${posterImg(m, "poster lg")}
          <div class="grow"><div class="title-l">${esc(m.title)}</div>
            <div class="body-s">${m.year || ""} · ${m.runtime ? m.runtime + " min" : ""} · ${esc(m.studio || "")}</div>
            <div class="meta">${status}</div>
            <label class="switch-row"><span class="grow label-l">Monitored</span>
              <mdui-switch data-a="mon" ${m.monitored ? "checked" : ""}></mdui-switch></label>
          </div></div>
        <div class="btn-row"><mdui-button variant="tonal" data-a="search">${slotIcon("search")}Auto search</mdui-button>
          <mdui-button variant="outlined" data-a="pick">${slotIcon("list")}Pick release</mdui-button></div>
        <p class="overview">${esc(m.overview || "")}</p>
        ${f ? `<div class="section-title">File</div><mdui-card variant="filled" class="card">
          <div class="title-s" style="word-break:break-all">${esc(f.relativePath)}</div>
          <div class="meta"><span class="tag">${esc(f.quality?.quality?.name || "")}</span><span class="tag">${size(f.size)}</span>
            ${(f.languages || []).map((l) => `<span class="tag">${esc(l.name)}</span>`).join("")}</div>
          <div class="btn-row" style="margin-top:12px"><mdui-button variant="text" data-a="del-file">${slotIcon("del")}Delete file</mdui-button></div></mdui-card>` : ""}
        <div class="section-title">Danger zone</div>
        <mdui-button variant="outlined" data-a="delete">${slotIcon("del")}Delete movie</mdui-button>`;
      c.onclick = async (e) => {
        const a = e.target.closest("[data-a]")?.dataset.a; if (!a || a === "mon") return;
        try {
          if (a === "search") { await arr("radarr", "post", "/api/v3/command", { body: { name: "MoviesSearch", movieIds: [id] } }); snack("Searching"); }
          if (a === "pick") openReleases("radarr", { movieId: id }, m.title, null, page);
          if (a === "del-file") {
            const r = await confirmDialog("Delete file?", esc(f.relativePath), "Delete",
              [{ label: "Stop monitoring it (or Radarr downloads it again)", on: m.monitored }], true);
            if (r.ok) {
              await arr("radarr", "delete", `/api/v3/moviefile/${f.id}`);
              if (r.checked) await arr("radarr", "put", "/api/v3/movie/editor", { body: { movieIds: [id], monitored: false } });
              rescanJellyfin();
              snack(r.checked ? "File deleted, movie unmonitored" : "File deleted"); page.refresh();
            }
          }
          if (a === "delete") {
            const r = await confirmDialog(`Delete ${m.title}?`, "It will be removed from Radarr.", "Delete",
              ["Also delete files from disk", { label: "Keep import lists from adding it back", on: true }], true);
            if (r.ok) {
              await arr("radarr", "delete", `/api/v3/movie/${id}`, { query: { deleteFiles: r.switches[0], addImportExclusion: r.switches[1] } });
              if (r.switches[0]) rescanJellyfin();
              snack("Movie deleted"); await back(); loadLibrary();
            }
          }
        } catch (err) { fail(err); }
      };
      c.onchange = async (e) => {
        if (e.target.dataset.a !== "mon") return;
        try { m.monitored = e.target.checked; await arr("radarr", "put", `/api/v3/movie/${id}`, { body: m }); snack(m.monitored ? "Monitored" : "Unmonitored"); }
        catch (err) { e.target.checked = !e.target.checked; fail(err); }
      };
    } catch (e) { c.innerHTML = empty("movie", esc(String(e))); }
  });
  return page;
}
