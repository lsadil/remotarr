import { $, esc, size, ageText, snack, fail, empty, showError, icon, slotIcon, load, save } from "./core.js";
import { settings, arr } from "./state.js";
import { openPage } from "./overlays.js";
import { findPicked, askReplace, sendPick, removePicked, deleteFiles } from "./picks.js";
import { trackerName, trackersDown, retestTrackers, downText, stillDownText } from "./trackers.js";
import { dismiss, isDismissed, trackerKey } from "./dismissed.js";

const RESOLUTIONS = [["2160", "4K"], ["1080", "1080p"], ["720", "720p"], ["sd", "SD"], ["0", "Unknown quality"]];
function resKey(r) {
  const n = r.quality?.quality?.resolution || 0;
  return n >= 2160 ? "2160" : n >= 1080 ? "1080" : n >= 720 ? "720" : n > 0 ? "sd" : "0";
}
function episodesTag(r) {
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
  // "C411" must match "C411 (Prowlarr)".
  const f = { tracker: tracker ?? settings.preferredTracker ?? "", type: "", res: "" };
  const test = {
    tracker: (r, v) => r.indexer.toLowerCase().includes(v.toLowerCase()),
    type: (r, v) => (v === "pack") === !!r.fullSeason,
    res: (r, v) => resKey(r) === v,
  };
  let hideRejected = false, sort = load("remotarr-rel-sort", "seeders");
  let releases = null, down = null, retest = null;
  const matching = (skip) => releases.filter((r) => (!hideRejected || !r.rejected) &&
    Object.keys(test).every((k) => k === skip || !f[k] || test[k](r, f[k])));
  function chipRow(key, allLabel, options, alwaysShow = false) {
    const base = matching(key);
    const isOn = (v) => (key === "tracker" ? !!f.tracker && test.tracker({ indexer: v }, f.tracker) : f[key] === v);
    const items = options.map(([v, label]) => [v, label, base.filter((r) => test[key](r, v)).length])
      .filter(([v, , n]) => n || isOn(v));
    if (!alwaysShow && !f[key] && items.length < 2) return "";
    const chip = (v, label, on) => `<mdui-chip class="chip" variant="filter" ${on ? "selected" : ""} data-k="${key}" data-v="${esc(v)}">${esc(label)}</mdui-chip>`;
    return `<div class="chips">${chip("", `${allLabel} (${base.length})`, !f[key])}${items.map(([v, label, n]) => chip(v, `${label} (${n})`, isOn(v))).join("")}</div>`;
  }
  const keyOf = (d) => trackerKey(d.indexer.name);
  // With no results, a tracker that's down may be the reason: name it even if dismissed
  const noted = () => (releases.length ? down.filter((d) => !isDismissed([keyOf(d)])) : down);
  const downNote = () => (!noted().length ? "" : releases.length
    ? `<div class="switch-row"><span class="grow body-s">${esc(downText(noted()))}</span><mdui-button variant="text" data-retry>Try again</mdui-button>
      <mdui-button-icon class="row-action" data-dismiss aria-label="Dismiss">${icon("close")}</mdui-button-icon></div>`
    : `<p class="body-s">${esc(downText(down))}</p>`);
  // Sonarr/Radarr report a tracker 5 s after it failed, so one that failed in this search shows up late
  const recheck = (c, search) => setTimeout(async () => {
    const late = (await trackersDown(service)).filter((d) => !down.some((x) => x.name === d.name) && !search.some((r) => r.indexer === d.indexer.name));
    if (!late.length || releases !== search || !c.isConnected) return;
    down = [...down, ...late];
    $("[data-down]", c).innerHTML = downNote();
  }, 7000);
  const retry = () => { retest = noted(); releases = null; page.refresh(); };
  const page = openPage(title, async (c) => {
    if (!releases) {
      const tested = retest || [];
      retest = null;
      const progress = (text) => { c.innerHTML = `<mdui-linear-progress></mdui-linear-progress>
        <p class="body-s" style="text-align:center;margin-top:16px">${esc(text)}</p>`; };
      if (tested.length) {
        progress(`Checking ${tested.map((d) => d.name).join(", ")}… this can take up to a minute.`);
        down = [...down.filter((d) => !tested.includes(d)), ...await retestTrackers(service, tested)];
      } else down = null;
      progress("Searching every tracker… this can take up to a minute.");
      try {
        const found = await arr(service, "get", "/api/v3/release", { query });
        down ??= await trackersDown(service);
        releases = found;
      }
      catch (e) { showError(c, "search", e, () => page.refresh(), { settings: false }); return; }
      if (f.tracker && !releases.some((r) => test.tracker(r, f.tracker))) f.tracker = "";
      down = down.filter((d) => !releases.some((r) => r.indexer === d.indexer.name));
      const still = down.filter((d) => tested.some((t) => t.name === d.name));
      if (still.length && c.isConnected) snack(stillDownText(still));
      recheck(c, releases);
    }
    if (!releases.length) {
      c.innerHTML = `${empty("search", `No releases found<div data-down>${downNote()}</div>`)}
        <div class="btn-row err-actions"><mdui-button variant="tonal" data-retry>Try again</mdui-button></div>`;
      c.onclick = (e) => { if (e.target.closest("[data-retry]")) retry(); };
      return;
    }
    const indexers = [...new Set(releases.map((r) => r.indexer))].sort();
    const shown = matching(null).sort((a, b) => (a.rejected - b.rejected) || (REL_SORTS[sort] || REL_SORTS.seeders)(a, b));
    const perEp = (r) => {
      const n = r.fullSeason ? epCount : (r.episodeNumbers?.length || r.mappedEpisodeNumbers?.length || 0);
      return n > 1 ? `<span class="tag">≈ ${size(r.size / n)}/ep</span>` : "";
    };
    c.innerHTML = `
      <div data-down>${downNote()}</div>
      ${chipRow("tracker", "All trackers", indexers.map((n) => [n, trackerName(n)]), true)}
      ${chipRow("type", "Packs & episodes", [["pack", "Season packs"], ["ep", "Episodes"]])}
      ${chipRow("res", "Any quality", RESOLUTIONS)}
      <div class="switch-row"><mdui-select id="rel-sort" class="mini-select" variant="outlined" value="${sort}">${slotIcon("expand", "end-icon")}
          ${[["seeders", "Most seeders"], ["size", "Largest"], ["smallest", "Smallest"], ["age", "Newest"]].map(([v, l]) => `<mdui-menu-item value="${v}">${l}</mdui-menu-item>`).join("")}</mdui-select>
        <span class="grow body-s" style="text-align:right">Hide rejected</span>
        <mdui-switch id="hide-rej" ${hideRejected ? "checked" : ""}></mdui-switch></div>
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
          <div class="actions"><mdui-button variant="${r.rejected ? "outlined" : "tonal"}" data-i="${releases.indexOf(r)}">${slotIcon("download")}${r.rejected ? "Download anyway" : "Download"}</mdui-button></div>
        </div>`).join("") : empty("search", "No release for this filter")}`;
    c.onclick = async (e) => {
      if (e.target.closest("[data-retry]")) { retry(); return; }
      if (e.target.closest("[data-dismiss]")) {
        const drawNote = () => { const el = $("[data-down]", c); if (el) el.innerHTML = downNote(); };
        dismiss(noted().map(keyOf), drawNote);
        drawNote();
        return;
      }
      const chip = e.target.closest(".chip");
      if (chip) { f[chip.dataset.k] = chip.dataset.v; page.refresh(); return; }
      const b = e.target.closest("[data-i]"); if (!b) return;
      const r = releases[+b.dataset.i];
      b.disabled = true;
      try {
        const picked = await findPicked(service, query, r);
        const isFirst = !picked.downloads.length && !picked.files.length;
        const choice = isFirst ? null : await askReplace(service, picked, r);
        if (!isFirst && !choice) { b.disabled = false; return; }
        await sendPick(service, picked, r);
        b.innerHTML = `${slotIcon("check")}Sent`;
        try {
          snack(isFirst ? "Sent to qBittorrent. It will appear in Jellyfin once downloaded."
            : choice === "add" ? "Sent to qBittorrent. Both releases are downloading."
            : choice === "delete" ? await deleteFiles(service, picked) : await removePicked(service, picked, r));
        } catch (err) { fail(err); }
        parentPage?.refresh();
      } catch (err) { b.disabled = false; fail(err); }
    };
    c.onchange = (e) => {
      if (e.target.id === "hide-rej") { hideRejected = e.target.checked; page.refresh(); }
      if (e.target.id === "rel-sort") { sort = e.target.value; save("remotarr-rel-sort", sort); page.refresh(); }
    };
  });
}
