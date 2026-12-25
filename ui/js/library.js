import { $, $$, icon, esc, size, posterImg, isFuture, fail, spinner, empty, segmented, setSeg, limitSegments, load, save, forget } from "./core.js";
import { settings, arr, svcOf, currentView, kinds } from "./state.js";
import { registerView } from "./nav.js";
import { onSearch, searchText } from "./search.js";
import { openFilterSheet, checkRow, choiceChips, sheetLabel, viewState, triFilter, isFiltered, sorter, filterTab, sortTab } from "./filter-sheet.js";
import { livePct } from "./live.js";
import { loadQueue, openSeries, openMovie } from "./media-pages.js";
export let libKind = "shows";
export let libItems = [];
export let queueMap = {}; // seriesId/movieId/"ep"+episodeId -> {p: 0..1, hash}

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
export let libCache = load(LIB_KEY, {});
export const saveLibCache = () => save(LIB_KEY, libCache);
export const clearLibCache = () => { libCache = {}; forget(LIB_KEY); };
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
const libView = viewState("remotarr-lib-view", { sort: "az", asc: true, display: "list", badges: true, filters: { shows: {}, movies: {} } });
const kindFilters = () => (libView.filters[libKind] ||= {});
const kindSorts = () => Object.fromEntries(Object.entries(LIB_SORTS).filter(([, s]) => !s.shows || libKind === "shows"));
export const libFiltered = () => isFiltered(libView.filters[libKind]);

export function openLibrarySheet() {
  openFilterSheet([
    filterTab(() => LIB_FILTERS[libKind], kindFilters),
    sortTab(kindSorts, libView),
    {
      id: "display", label: "Display",
      render: () => sheetLabel("Display mode") + choiceChips("display", DISPLAYS, libView.display)
        + sheetLabel("Badges") + checkRow("badges", libKind === "shows" ? "Missing episodes and downloads" : "Downloads", libView.badges),
      click: (t) => {
        const c = t.closest("[data-choice]"); if (c) libView.display = c.dataset.v;
        if (t.closest("[data-check]")) libView.badges = !libView.badges;
      },
    },
  ], () => { libView.save(); renderLibrary(); });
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
  const passes = triFilter(LIB_FILTERS[libKind], kindFilters());
  const items = libItems.filter((i) => (!f || i.title.toLowerCase().includes(f)) && passes(i)).sort(sorter(kindSorts(), libView, "az"));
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
window.addEventListener("remotarr:library-changed", () => loadLibrary());
