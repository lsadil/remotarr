import { $, icon, esc, size, ageText, snack, fail, empty } from "./core.js";
import { settings, arr } from "./state.js";
import { openPage } from "./overlays.js";

export const trackerName = (n) => n.replace(/ \(Prowlarr\)$/, "");
export const RESOLUTIONS = [["2160", "4K"], ["1080", "1080p"], ["720", "720p"], ["sd", "SD"], ["0", "Unknown quality"]];
export function resKey(r) {
  const n = r.quality?.quality?.resolution || 0;
  return n >= 2160 ? "2160" : n >= 1080 ? "1080" : n >= 720 ? "720" : n > 0 ? "sd" : "0";
}
export function episodesTag(r) {
  const eps = r.episodeNumbers?.length ? r.episodeNumbers : r.mappedEpisodeNumbers || [];
  if (r.fullSeason || !eps.length) return "";
  const e = (n) => "E" + String(n).padStart(2, "0");
  return `<span class="tag">${eps.length > 1 ? `${e(Math.min(...eps))}–${e(Math.max(...eps))}` : e(eps[0])}</span>`;
}

const REL_SORTS = {
  seeders: (a, b) => (b.seeders ?? 0) - (a.seeders ?? 0),
  size: (a, b) => b.size - a.size,
  smallest: (a, b) => a.size - b.size,
  age: (a, b) => (a.ageHours ?? a.age * 24) - (b.ageHours ?? b.age * 24),
};

export function openReleases(service, query, title, tracker = null, parentPage = null, epCount = 0) {
  // Tracker matches by substring so a preferred "C411" matches "C411 (Prowlarr)".
  const f = { tracker: tracker ?? settings.preferredTracker ?? "", type: "", res: "" };
  const test = {
    tracker: (r, v) => r.indexer.toLowerCase().includes(v.toLowerCase()),
    type: (r, v) => (v === "pack") === !!r.fullSeason,
    res: (r, v) => resKey(r) === v,
  };
  let hideRejected = false, sort = localStorage.getItem("remotarr-rel-sort") || "seeders";
  let releases = null;
  // Every filter except `skip`, so a row's counts reflect the other rows' choices.
  const matching = (skip) => releases.filter((r) => (!hideRejected || !r.rejected) &&
    Object.keys(test).every((k) => k === skip || !f[k] || test[k](r, f[k])));
  function chipRow(key, allLabel, options, alwaysShow = false) {
    const base = matching(key);
    const isOn = (v) => (key === "tracker" ? !!f.tracker && test.tracker({ indexer: v }, f.tracker) : f[key] === v);
    const items = options.map(([v, label]) => [v, label, base.filter((r) => test[key](r, v)).length])
      .filter(([v, , n]) => n || isOn(v));
    if (!alwaysShow && !f[key] && items.length < 2) return "";
    const chip = (v, label, on) => `<button class="chip ${on ? "on" : ""}" data-k="${key}" data-v="${esc(v)}">${icon("check")}${esc(label)}</button>`;
    return `<div class="chips">${chip("", `${allLabel} (${base.length})`, !f[key])}${items.map(([v, label, n]) => chip(v, `${label} (${n})`, isOn(v))).join("")}</div>`;
  }
  const page = openPage(title, async (c) => {
    if (!releases) {
      c.innerHTML = `<div class="progress indeterminate"><span></span></div>
        <p class="body-s" style="text-align:center;margin-top:16px">Searching every tracker… this can take up to a minute.</p>`;
      try { releases = await arr(service, "get", "/api/v3/release", { query }); }
      catch (e) { c.innerHTML = empty("search", esc(String(e))); return; }
      if (f.tracker && !releases.some((r) => test.tracker(r, f.tracker))) f.tracker = "";
    }
    const indexers = [...new Set(releases.map((r) => r.indexer))].sort();
    const shown = matching(null).sort((a, b) => (a.rejected - b.rejected) || (REL_SORTS[sort] || REL_SORTS.seeders)(a, b));
    const perEp = (r) => {
      const n = r.fullSeason ? epCount : (r.episodeNumbers?.length || r.mappedEpisodeNumbers?.length || 0);
      return n > 1 ? `<span class="tag">≈ ${size(r.size / n)}/ep</span>` : "";
    };
    c.innerHTML = `
      ${chipRow("tracker", "All trackers", indexers.map((n) => [n, trackerName(n)]), true)}
      ${chipRow("type", "Packs & episodes", [["pack", "Season packs"], ["ep", "Episodes"]])}
      ${chipRow("res", "Any quality", RESOLUTIONS)}
      <div class="switch-row"><select id="rel-sort" class="bare-select" aria-label="Sort" style="padding-left:0">
          ${[["seeders", "Most seeders"], ["size", "Largest"], ["smallest", "Smallest"], ["age", "Newest"]].map(([v, l]) => `<option value="${v}" ${v === sort ? "selected" : ""}>${l}</option>`).join("")}</select>
        <span class="grow body-s" style="text-align:right">Hide rejected</span>
        <label class="switch"><input type="checkbox" id="hide-rej" ${hideRejected ? "checked" : ""}><span></span></label></div>
      ${shown.length ? shown.map((r, i) => `
        <div class="release ${r.rejected ? "rejected" : ""}">
          <div class="title-s">${esc(r.title)}</div>
          <div class="meta">
            <span class="tag accent">${esc(r.quality?.quality?.name || "?")}</span>
            <span class="tag">${size(r.size)}</span>${perEp(r)}
            <span class="tag ok">▲ ${r.seeders ?? "?"}</span>
            <span class="tag">${ageText(r.ageHours ?? (r.age ?? 0) * 24)}</span>
            ${r.fullSeason ? `<span class="tag">Season pack</span>` : episodesTag(r)}
            ${(r.languages || []).slice(0, 3).map((l) => `<span class="tag">${esc(l.name)}</span>`).join("")}
            <span class="body-s">${esc(trackerName(r.indexer))}</span>
          </div>
          ${r.rejected ? `<div class="reasons">${(r.rejections || []).map((x) => esc(typeof x === "string" ? x : x.reason)).join("<br>")}</div>` : ""}
          <div class="actions"><button class="btn ${r.rejected ? "outlined" : "tonal"}" data-i="${releases.indexOf(r)}">${icon("download")}${r.rejected ? "Download anyway" : "Download"}</button></div>
        </div>`).join("") : empty("search", "No release for this filter")}`;
    c.onclick = async (e) => {
      const chip = e.target.closest(".chip");
      if (chip) { f[chip.dataset.k] = chip.dataset.v; page.refresh(); return; }
      const b = e.target.closest("button[data-i]"); if (!b) return;
      const r = releases[+b.dataset.i];
      b.disabled = true;
      try {
        await arr(service, "post", "/api/v3/release", { body: { guid: r.guid, indexerId: r.indexerId } });
        b.innerHTML = `${icon("check")}Sent`; snack("Sent to qBittorrent. It will appear in Jellyfin once downloaded.");
        parentPage?.refresh();
      } catch (err) { b.disabled = false; fail(err); }
    };
    c.onchange = (e) => {
      if (e.target.id === "hide-rej") { hideRejected = e.target.checked; page.refresh(); }
      if (e.target.id === "rel-sort") { sort = e.target.value; localStorage.setItem("remotarr-rel-sort", sort); page.refresh(); }
    };
  });
}
