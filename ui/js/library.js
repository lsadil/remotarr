import { $, $$, icon, esc, size, posterImg, fail, spinner, empty, showError, load, save, forget, renderTabs, animateIn, tabSwitcher, paint, pane } from "./core.js";
import { settings, arr, currentView, kinds } from "./state.js";
import { registerView } from "./nav.js";
import { onSearch, searchText } from "./search.js";
import { openFilterSheet, checkRow, choiceChips, sheetLabel, viewState, triFilter, isFiltered, sorter, filterTab, sortTab } from "./filter-sheet.js";
import { livePct } from "./live.js";
import { loadQueue } from "./media-pages.js";
import { category } from "./categories.js";
let libKind = null;
let libItems = [];
let queueMap = {};
const fetchedAt = {};
const libPane = () => pane($("#lib-list"), libKind);

async function loadLibrary() {
  if (!kinds().length) {
    paint(pane($("#lib-list"), "none"), empty("settings", `Set up Sonarr or Radarr in Settings to see your library.<br><br><mdui-button variant="tonal" onclick="openSettings()">Open settings</mdui-button>`));
    return;
  }
  const kind = libKind, cat = category(kind), shown = libCache[kind], list = libPane();
  if (shown) { libItems = shown.items; queueMap = shown.queue; renderLibrary(); }
  else paint(list, spinner());
  if (shown && Date.now() - (fetchedAt[kind] || 0) < 30000) return;
  fetchedAt[kind] = Date.now();
  try {
    const [items, q] = await Promise.all([
      arr(cat.service, "get", cat.list),
      loadQueue(cat.service),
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
    fetchedAt[kind] = 0;
    if (shown) return fail(e);
    showError(list, "settings", e, loadLibrary);
  }
}

const LIB_KEY = "remotarr-library";
let libCache = load(LIB_KEY, {});
const saveLibCache = () => save(LIB_KEY, libCache);
export const clearLibCache = () => { libCache = {}; forget(LIB_KEY); };
const slimItem = (i) => ({
  id: i.id, title: i.title, sortTitle: i.sortTitle, year: i.year, status: i.status, monitored: i.monitored,
  statistics: i.statistics && { episodeFileCount: i.statistics.episodeFileCount, episodeCount: i.statistics.episodeCount, sizeOnDisk: i.statistics.sizeOnDisk },
  images: (i.images || []).filter((x) => x.coverType === "poster").map((x) => ({ coverType: x.coverType, remoteUrl: x.remoteUrl })),
  hasFile: i.hasFile, sizeOnDisk: i.sizeOnDisk, movieFile: i.movieFile && { quality: i.movieFile.quality },
  digitalRelease: i.digitalRelease, physicalRelease: i.physicalRelease, inCinemas: i.inCinemas, added: i.added,
});

const sizeOf = (i) => i.statistics?.sizeOnDisk ?? i.sizeOnDisk ?? 0;
const BASE_SORTS = {
  az: { label: "Alphabetically", asc: true, cmp: (a, b) => (a.sortTitle || a.title).localeCompare(b.sortTitle || b.title) },
  added: { label: "Date added", asc: false, cmp: (a, b) => new Date(a.added || 0) - new Date(b.added || 0) },
  size: { label: "Size on disk", asc: false, cmp: (a, b) => sizeOf(a) - sizeOf(b) },
  year: { label: "Year", asc: false, cmp: (a, b) => (a.year || 0) - (b.year || 0) },
};
const BASE_FILTERS = [
  ["downloading", "Downloading", (i) => !!queueMap[i.id]],
  ["monitored", "Monitored", (i) => i.monitored],
];
const kindFiltersDefs = () => [...category(libKind).filters, ...BASE_FILTERS];
const DISPLAYS = [["compact", "Compact grid"], ["comfortable", "Comfortable grid"], ["list", "List"]];
const libView = viewState("remotarr-lib-view", { sort: "az", asc: true, display: "list", badges: true, filters: { shows: {}, movies: {} } });
const kindFilters = () => (libView.filters[libKind] ||= {});
const kindSorts = () => ({ ...BASE_SORTS, ...category(libKind).sorts });
const libFiltered = () => isFiltered(libView.filters[libKind]);

function openLibrarySheet() {
  openFilterSheet([
    filterTab(kindFiltersDefs, kindFilters),
    sortTab(kindSorts, libView),
    {
      id: "display", label: "Display",
      render: () => sheetLabel("Display mode") + choiceChips("display", DISPLAYS, libView.display)
        + sheetLabel("Badges") + checkRow("badges", category(libKind).badges, libView.badges),
      click: (t) => {
        const c = t.closest("[data-choice]"); if (c) libView.display = c.dataset.v;
        if (t.closest("[data-check]")) libView.badges = !libView.badges;
      },
    },
  ], () => { libView.save(); renderLibrary(); });
}

function libRow(i) {
  const cat = category(libKind), dl = queueMap[i.id], pct = cat.progress(i), line = cat.line(i);
  let tags = cat.tags(i);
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
  const dl = queueMap[i.id], missing = category(libKind).missing?.(i) ?? 0;
  const badges = !libView.badges ? "" : (missing ? `<span class="badge">${missing}</span>` : "")
    + (dl ? `<span class="badge alt" data-hash="${dl.hash}" data-short>${Math.round(livePct(dl) * 100)}%</span>` : "");
  return `<div class="tile ${libView.display}" data-id="${i.id}">${posterImg(i, "cover-img")}
    ${badges ? `<div class="badges">${badges}</div>` : ""}<div class="t-title"><span>${esc(i.title)}</span></div></div>`;
}

function renderLibrary() {
  const f = searchText("library");
  const passes = triFilter(kindFiltersDefs(), kindFilters());
  const items = libItems.filter((i) => (!f || i.title.toLowerCase().includes(f)) && passes(i)).sort(sorter(kindSorts(), libView, "az"));
  if (currentView === "library") $("#btn-filter").classList.toggle("on", libFiltered());
  const list = libPane();
  if (!items.length) { paint(list, empty(category(libKind).icon, f || libFiltered() ? "No match" : "Nothing here yet. Add something in Discover.")); return; }
  paint(list, libView.display === "list"
    ? `<div class="list">${items.map(libRow).join("")}</div>`
    : `<div class="lib-grid">${items.map(libTile).join("")}</div>`);
  $$(".tag svg", list).forEach((s) => s.setAttribute("style", "width:14px;height:14px;margin-right:4px"));
}
const libTabs = tabSwitcher($("#lib-tabs"), $("#view-library"), (v, dir) => { libKind = v; animateIn(libPane(), dir); loadLibrary(); });
function libraryUseKinds(k) {
  if (!k.includes(libKind)) libKind = k[0] ?? null;
  renderTabs($("#lib-tabs"), k.map((id) => [id, category(id).label]), libKind);
  libTabs.set(libKind);
}
registerView("library", { title: "Library", show: loadLibrary, refresh: () => { fetchedAt[libKind] = 0; loadLibrary(); }, services: libraryUseKinds, search: true, filter: { open: openLibrarySheet, active: libFiltered } });
onSearch("library", { placeholder: () => "Search your library", input: renderLibrary });
$("#lib-list").addEventListener("click", (e) => {
  const r = e.target.closest("[data-id]"); if (!r) return;
  category(libKind).open(+r.dataset.id);
});
window.addEventListener("remotarr:library-changed", () => loadLibrary());
