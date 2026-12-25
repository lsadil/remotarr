import { $, $$, icon, esc, posterImg, snack, fail, spinner, empty, segmented, setSeg, slotIcon, limitSegments } from "./core.js";
import { openSearch, onSearch } from "./search.js";
import { registerView } from "./nav.js";
import { settings, arr, svcOf, cache, cached } from "./state.js";
import { back, openSheet } from "./overlays.js";
import { openSeries, openMovie } from "./library.js";
import { trackerName, openReleases } from "./releases.js";

export let discKind = "shows";
export let discTracker = null; // null = automatic
export let discResults = [];

export async function loadTrackerChips() {
  const el = $("#disc-trackers");
  try {
    const idx = await cached("indexers-" + discKind, () => arr(svcOf(discKind), "get", "/api/v3/indexer"));
    const names = idx.filter((i) => i.enableInteractiveSearch !== false).map((i) => i.name);
    el.innerHTML = `<mdui-chip class="chip" variant="filter" ${discTracker === null ? "selected" : ""} data-t="">Automatic</mdui-chip>` +
      names.sort((a, b) => (b.toLowerCase().includes((settings.preferredTracker || "~").toLowerCase())) - (a.toLowerCase().includes((settings.preferredTracker || "~").toLowerCase())) || a.localeCompare(b))
        .map((n) => `<mdui-chip class="chip" variant="filter" ${discTracker === n ? "selected" : ""} data-t="${esc(n)}">${esc(trackerName(n))}</mdui-chip>`).join("");
  } catch { el.innerHTML = ""; }
}
$("#disc-trackers").addEventListener("click", (e) => {
  const c = e.target.closest(".chip"); if (!c) return;
  discTracker = c.dataset.t || null;
  $$(".chip", $("#disc-trackers")).forEach((x) => (x.selected = x === c));
  snack(discTracker ? `New additions: you'll pick a ${trackerName(discTracker)} release` : "New additions: best release, any tracker");
});
export function setDiscKind(v) {
  discKind = v; discResults = [];
  discoverPrompt();
}
export function discoverPrompt() {
  if (discResults.length) return;
  $("#disc-list").innerHTML = `<div class="empty">${icon("search")}<div>Find a ${discKind === "shows" ? "show" : "movie"} to add</div>
    <mdui-button variant="tonal" data-a="open-search" style="margin-top:16px">${slotIcon("search")}Search</mdui-button></div>`;
}
segmented($('[data-seg="disc"]'), (v) => { setDiscKind(v); loadTrackerChips(); });
function discoverUseKinds(k) {
  limitSegments($('[data-seg="disc"]'), k);
  if (k.length && !k.includes(discKind)) { setSeg($('[data-seg="disc"]'), k[0]); setDiscKind(k[0]); }
}
registerView("discover", { title: "Discover", show: () => { loadTrackerChips(); discoverPrompt(); }, services: discoverUseKinds, search: true });
onSearch("discover", { placeholder: () => (discKind === "shows" ? "Search a new show" : "Search a new movie"), submit: (term) => searchDiscover(term) });

export async function searchDiscover(term) {
  if (!term) return;
  const list = $("#disc-list");
  list.innerHTML = spinner();
  try {
    const service = svcOf(discKind);
    discResults = await arr(service, "get", discKind === "shows" ? "/api/v3/series/lookup" : "/api/v3/movie/lookup", { query: { term } });
    if (!discResults.length) { list.innerHTML = empty("search", "No results"); return; }
    list.innerHTML = `<div class="list">${discResults.slice(0, 30).map((r, i) => {
      const inLib = r.id > 0;
      const sub = discKind === "shows"
        ? `${r.year || ""} · ${esc(r.network || "")} · ${r.statistics?.seasonCount ?? r.seasons?.filter((s) => s.seasonNumber > 0).length ?? 0} seasons`
        : `${r.year || ""} · ${r.runtime ? r.runtime + " min" : ""} · ${esc(r.studio || "")}`;
      return `<button class="row click" data-i="${i}">${posterImg(r)}
        <div class="grow"><div class="title-m ellipsis">${esc(r.title)}</div><div class="body-s">${sub}</div>
        <div class="meta">${inLib ? `<span class="tag ok">In library</span>` : `<span class="tag accent">${icon("add").replace('class="i"', 'class="i" style="width:14px;height:14px;margin-right:2px"')}Add</span>`}</div>
        <div class="body-s" style="margin-top:6px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(r.overview || "")}</div></div>
      </button>`;
    }).join("")}</div>`;
  } catch (err) { list.innerHTML = empty("search", esc(String(err))); }
}

$("#disc-list").addEventListener("click", (e) => {
  if (e.target.closest("[data-a=open-search]")) return openSearch();
  const r = e.target.closest(".row[data-i]"); if (!r) return;
  const item = discResults[+r.dataset.i];
  if (item.id > 0) return discKind === "shows" ? openSeries(item.id) : openMovie(item.id);
  openAddSheet(discKind, item);
});

export async function openAddSheet(kind, item) {
  const service = svcOf(kind);
  let profiles, roots;
  try {
    [profiles, roots] = await Promise.all([
      cached("qp-" + service, () => arr(service, "get", "/api/v3/qualityprofile")),
      cached("rf-" + service, () => arr(service, "get", "/api/v3/rootfolder")),
    ]);
  } catch (err) { return fail(err); }
  const prefQ = localStorage.getItem("qp-" + service);
  const trackerLabel = discTracker ? trackerName(discTracker) : null;
  const sheet = openSheet(`
    <div class="hero">${posterImg(item)}<div class="grow"><div class="title-l">${esc(item.title)}</div><div class="body-s">${item.year || ""}</div></div></div>
    <mdui-select id="add-q" variant="outlined" label="Quality profile" value="${esc(profiles.some((p) => String(p.id) === prefQ) ? prefQ : String(profiles[0]?.id ?? ""))}">
      ${profiles.map((p) => `<mdui-menu-item value="${p.id}">${esc(p.name)}</mdui-menu-item>`).join("")}</mdui-select>
    <mdui-select id="add-root" variant="outlined" label="Folder" value="${esc(roots[0]?.path ?? "")}">
      ${roots.map((r) => `<mdui-menu-item value="${esc(r.path)}">${esc(r.path)}</mdui-menu-item>`).join("")}</mdui-select>
    ${kind === "shows" ? `<mdui-select id="add-mon" variant="outlined" label="Monitor" value="latestSeason">
        <mdui-menu-item value="all">All episodes</mdui-menu-item><mdui-menu-item value="future">Future episodes only</mdui-menu-item>
        <mdui-menu-item value="latestSeason">Latest season</mdui-menu-item><mdui-menu-item value="firstSeason">First season</mdui-menu-item>
        <mdui-menu-item value="missing">Missing episodes</mdui-menu-item><mdui-menu-item value="none">Nothing (just add)</mdui-menu-item></mdui-select>` : ""}
    <div class="section-title" style="margin-top:16px">Download</div>
    <mdui-radio-group id="add-mode" value="${trackerLabel ? "pick" : "auto"}">
      <mdui-radio value="auto"><div class="label-l">Automatic</div><div class="body-s">Best release from any tracker, now and for new episodes</div></mdui-radio>
      <mdui-radio value="pick"><div class="label-l">Let me pick the release</div><div class="body-s">${trackerLabel ? `Filtered on ${esc(trackerLabel)}` : "Choose the tracker and file yourself"}</div></mdui-radio>
    </mdui-radio-group>
    <mdui-button variant="filled" full-width id="add-go" style="margin-top:16px">${slotIcon("add")}Add ${kind === "shows" ? "show" : "movie"}</mdui-button>`,
    (el) => {
      $("#add-go", el).onclick = async () => {
        const btn = $("#add-go", el); btn.disabled = true;
        const qp = +$("#add-q", el).value; localStorage.setItem("qp-" + service, String(qp));
        const auto = $("#add-mode", el).value === "auto";
        const body = { ...item, qualityProfileId: qp, rootFolderPath: $("#add-root", el).value, monitored: true };
        try {
          let added;
          if (kind === "shows") {
            body.seasonFolder = true;
            body.addOptions = { monitor: $("#add-mon", el).value, searchForMissingEpisodes: auto, searchForCutoffUnmetEpisodes: false };
            added = await arr("sonarr", "post", "/api/v3/series", { body });
          } else {
            body.minimumAvailability = "announced";
            body.addOptions = { searchForMovie: auto, monitor: "movieOnly" };
            added = await arr("radarr", "post", "/api/v3/movie", { body });
          }
          await back();
          snack(auto ? `${item.title} added. Downloading the best release.` : `${item.title} added. Pick a release.`);
          for (const k in cache) if (k.startsWith("lib")) delete cache[k];
          if (kind === "shows") {
            const seasons = (added.seasons || []).filter((s) => s.seasonNumber > 0);
            const latest = seasons.length ? Math.max(...seasons.map((s) => s.seasonNumber)) : 1;
            const p = openSeries(added.id, latest);
            if (!auto) setTimeout(() => openReleases("sonarr", { seriesId: added.id, seasonNumber: latest }, `${added.title} · Season ${latest}`, discTracker, p), 400);
          } else {
            const p = openMovie(added.id);
            if (!auto) setTimeout(() => openReleases("radarr", { movieId: added.id }, added.title, discTracker, p), 400);
          }
        } catch (err) { btn.disabled = false; fail(err); }
      };
    });
  return sheet;
}
