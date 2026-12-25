import { $, $$, icon, esc, posterImg, snack, fail, spinner, empty, segmented, setSeg } from "./core.js";
import { settings, arr, svcOf, cache, cached } from "./state.js";
import { back, openSheet } from "./overlays.js";
import { openSeries, openMovie } from "./library.js";
import { trackerName, openReleases } from "./releases.js";

// ================================================================== DISCOVER
export let discKind = "shows";
export let discTracker = null; // null = automatic
export let discResults = [];

export async function loadTrackerChips() {
  const el = $("#disc-trackers");
  try {
    const idx = await cached("indexers-" + discKind, () => arr(svcOf(discKind), "get", "/api/v3/indexer"));
    const names = idx.filter((i) => i.enableInteractiveSearch !== false).map((i) => i.name);
    el.innerHTML = `<button class="chip ${discTracker === null ? "on" : ""}" data-t="">${icon("check")}Automatic</button>` +
      names.sort((a, b) => (b.toLowerCase().includes((settings.preferredTracker || "~").toLowerCase())) - (a.toLowerCase().includes((settings.preferredTracker || "~").toLowerCase())) || a.localeCompare(b))
        .map((n) => `<button class="chip ${discTracker === n ? "on" : ""}" data-t="${esc(n)}">${icon("check")}${esc(trackerName(n))}</button>`).join("");
  } catch { el.innerHTML = ""; }
}
$("#disc-trackers").addEventListener("click", (e) => {
  const c = e.target.closest(".chip"); if (!c) return;
  discTracker = c.dataset.t || null;
  $$(".chip", $("#disc-trackers")).forEach((x) => x.classList.toggle("on", x === c));
  snack(discTracker ? `New additions: you'll pick a ${trackerName(discTracker)} release` : "New additions: best release, any tracker");
});
export function setDiscKind(v) {
  discKind = v; discResults = []; $("#disc-list").innerHTML = "";
  $("#disc-query").placeholder = v === "shows" ? "Search a new show" : "Search a new movie";
}
segmented($('[data-seg="disc"]'), (v) => { setDiscKind(v); loadTrackerChips(); });
export function discoverUseKinds(k) {
  if (!k.includes(discKind)) { setSeg($('[data-seg="disc"]'), k[0]); setDiscKind(k[0]); }
}

$("#disc-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const term = $("#disc-query").value.trim(); if (!term) return;
  $("#disc-query").blur();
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
});

$("#disc-list").addEventListener("click", (e) => {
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
    <label class="field"><span>Quality profile</span><select id="add-q">${profiles.map((p) => `<option value="${p.id}" ${String(p.id) === prefQ ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>
    <label class="field"><span>Folder</span><select id="add-root">${roots.map((r) => `<option>${esc(r.path)}</option>`).join("")}</select></label>
    ${kind === "shows" ? `<label class="field"><span>Monitor</span><select id="add-mon">
        <option value="all">All episodes</option><option value="future">Future episodes only</option>
        <option value="latestSeason" selected>Latest season</option><option value="firstSeason">First season</option>
        <option value="missing">Missing episodes</option><option value="none">Nothing (just add)</option></select></label>` : ""}
    <div class="section-title" style="margin-top:16px">Download</div>
    <label class="radio-row"><input type="radio" name="mode" value="auto" ${trackerLabel ? "" : "checked"}><div><div class="label-l">Automatic</div><div class="body-s">Best release from any tracker, now and for new episodes</div></div></label>
    <label class="radio-row"><input type="radio" name="mode" value="pick" ${trackerLabel ? "checked" : ""}><div><div class="label-l">Let me pick the release</div><div class="body-s">${trackerLabel ? `Filtered on ${esc(trackerLabel)}` : "Choose the tracker and file yourself"}</div></div></label>
    <button class="btn filled block" id="add-go" style="margin-top:16px">${icon("add")}Add ${kind === "shows" ? "show" : "movie"}</button>`,
    (el) => {
      $("#add-go", el).onclick = async () => {
        const btn = $("#add-go", el); btn.disabled = true;
        const qp = +$("#add-q", el).value; localStorage.setItem("qp-" + service, String(qp));
        const auto = $('input[name="mode"]:checked', el).value === "auto";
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
          await back(); // close sheet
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
