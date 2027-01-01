import { $, icon, slotIcon, esc, dots, plural, spinner, size, posterImg, poster, backdrop, tintFrom, fmtDate, isFuture, snack, fail, showError, epCode } from "./core.js";
import { rescanJellyfin, arr, has } from "./state.js";
import { back, openPage, openSheet, confirmDialog } from "./overlays.js";
import { libItem } from "./library.js";
import { livePct } from "./live.js";
import { openReleases } from "./releases.js";
import { sentDownloads } from "./picks.js";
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
    for (const s of await sentDownloads(service, q.records || []))
      for (const k of [s.mediaId, ...s.episodeIds.map((id) => "ep" + id)]) map[k] ??= { p: 0, hash: s.hash };
    return map;
  } catch { return {}; }
}

const hero = (m, body) => `${backdrop(m)}
  <div class="hero">${posterImg(m, "poster lg")}
    <div class="grow"><div class="title-l">${esc(m.title)}</div>${body}</div></div>`;
const deleteAction = (what) => `<mdui-button-icon data-a="delete" aria-label="Delete ${what}">${icon("del")}</mdui-button-icon>`;
const overview = (text) => (text ? `<p class="overview">${esc(text)}</p><mdui-button variant="text" class="more" data-more hidden>Read more</mdui-button>` : "");

// The library already knows the title and artwork: show them while the rest loads
function preview(page, c, item) {
  if (!item || !c.querySelector(".spinner")) return;
  c.innerHTML = hero(item, `<div class="body-s">${item.year || ""}</div>`) + spinner();
  tintFrom(page.el, poster(item));
}
function draw(c, html) {
  const old = [".backdrop", ".poster.lg"].map((s) => [s, $(s, c)]);
  c.innerHTML = html;
  for (const [s, el] of old) if (el && $(s, c)?.outerHTML === el.outerHTML) $(s, c).replaceWith(el); // no flash of reloading artwork
  const text = $(".overview", c), more = $("[data-more]", c);
  if (!text) return;
  more.hidden = text.scrollHeight <= text.clientHeight + 1;
  more.onclick = () => { text.classList.add("open"); more.hidden = true; };
}

export function openSeries(id, openSeason = null) {
  const openSeasons = new Set(openSeason != null ? [openSeason] : []);
  const known = libItem("shows", id);
  const page = openPage(known?.title || "", async (c, page) => {
    preview(page, c, known);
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
      tintFrom(page.el, poster(s));
      draw(c, `${hero(s, `<div class="body-s">${dots(s.year, esc(s.network || ""), esc((s.status || "").replace(/^./, (x) => x.toUpperCase())))}</div>
            <div class="meta"><span class="tag">${st.episodeFileCount ?? 0}/${plural(st.episodeCount ?? 0, "episode")}</span>${st.sizeOnDisk ? `<span class="tag">${size(st.sizeOnDisk)}</span>` : ""}</div>
            <label class="switch-row"><span class="grow label-l">Monitored</span>
              <mdui-switch data-a="mon-series" ${s.monitored ? "checked" : ""}></mdui-switch></label>`)}
        <div class="btn-row"><mdui-button variant="tonal" data-a="search-all">${slotIcon("search")}Search missing</mdui-button>
          <mdui-button variant="outlined" data-a="subs" hidden>${slotIcon("search")}Search subtitles</mdui-button></div>
        ${overview(s.overview)}
        <div class="section-title">Seasons</div>
        ${seasons.map((se) => seasonHtml(se, eps.filter((e) => e.seasonNumber === se.seasonNumber), q, openSeasons.has(se.seasonNumber))).join("")}`);
      if (has.bazarr()) loadSeriesSubs(c, id);

      const act = async (t) => {
        const a = t.dataset.a, sn = t.dataset.season != null ? +t.dataset.season : null, eid = t.dataset.ep ? +t.dataset.ep : null;
        try {
          if (a === "ep") episodeSheet(s, eps.find((x) => x.id === eid), act);
          if (a === "toggle-season") { t.closest(".season").classList.toggle("open"); openSeasons.has(sn) ? openSeasons.delete(sn) : openSeasons.add(sn); return; }
          if (a === "search-all") { await arr("sonarr", "post", "/api/v3/command", { body: { name: "SeriesSearch", seriesId: id } }); snack("Searching all missing episodes"); }
          if (a === "subs") { await arr("bazarr", "patch", "/api/series", { query: { seriesid: id, action: "search-missing" } }); snack("Searching subtitles"); }
          if (a === "search-season") { await arr("sonarr", "post", "/api/v3/command", { body: { name: "SeasonSearch", seriesId: id, seasonNumber: sn } }); snack(`Searching season ${sn}`); }
          if (a === "pick-season") openReleases("sonarr", { seriesId: id, seasonNumber: sn }, `${s.title} · Season ${sn}`, null, page, eps.filter((x) => x.seasonNumber === sn).length);
          if (a === "search-ep") { await arr("sonarr", "post", "/api/v3/command", { body: { name: "EpisodeSearch", episodeIds: [eid] } }); snack("Searching episode"); }
          if (a === "pick-ep") { const ep = eps.find((x) => x.id === eid); openReleases("sonarr", { episodeId: eid }, `${s.title} · ${epCode(ep.seasonNumber, ep.episodeNumber)}`, null, page); }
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
          if (a === "delete") {
            const r = await confirmDialog(`Delete ${s.title}?`, "It will be removed from Sonarr.", "Delete",
              ["Also delete files from disk", { label: "Keep import lists from adding it back", on: true }], true);
            if (r.ok) {
              await arr("sonarr", "delete", `/api/v3/series/${id}`, { query: { deleteFiles: r.switches[0], addImportListExclusion: r.switches[1] } });
              if (r.switches[0]) rescanJellyfin();
              snack("Show deleted"); await back(); window.dispatchEvent(new Event("remotarr:library-changed"));
            }
          }
        } catch (err) { fail(err); }
      };
      c.onclick = (e) => { const t = e.target.closest("[data-a]"); if (t) act(t); };
      $("[data-a=delete]", page.el).onclick = (e) => act(e.currentTarget);
      c.onchange = async (e) => {
        const t = e.target.closest("[data-a]"); if (!t) return;
        try {
          if (t.dataset.a === "mon-series") s.monitored = t.checked;
          if (t.dataset.a === "mon-season") s.seasons.find((x) => x.seasonNumber === +t.dataset.season).monitored = t.checked;
          await arr("sonarr", "put", `/api/v3/series/${id}`, { body: s });
          snack(t.checked ? "Monitored" : "Unmonitored");
        } catch (err) { t.checked = !t.checked; fail(err); }
      };
    } catch (e) { showError(c, "tv", e, () => page.refresh(), { settings: false }); }
  }, deleteAction("show"));
  return page;
}

function episodeSheet(s, ep, act) {
  const row = (a, ic, label, cls = "") => `<button class="row click sheet-row ${cls}" data-a="${a}" data-ep="${ep.id}">${icon(ic)}<span class="grow">${label}</span></button>`;
  openSheet(`<div class="title-l">${esc(ep.title || "TBA")}</div>
    <div class="body-s">${dots(esc(s.title), epCode(ep.seasonNumber, ep.episodeNumber), ep.airDateUtc && fmtDate(ep.airDateUtc), ep.hasFile && size(ep.episodeFile?.size))}</div>
    ${ep.overview ? `<p class="body-m">${esc(ep.overview)}</p>` : ""}
    <div class="sheet-rows">${row("search-ep", "search", "Search automatically")}${row("pick-ep", "list", "Pick a release")}
      ${row("mon-ep", ep.monitored ? "bookmark" : "bookmarkOff", ep.monitored ? "Stop monitoring" : "Monitor")}
      ${ep.hasFile ? row("del-file", "del", "Delete file", "error-text") : ""}</div>`, (el) => {
    el.onclick = async (e) => {
      const t = e.target.closest("[data-a]"); if (!t || el.dataset.used) return;
      el.dataset.used = "1";
      await back();
      act(t);
    };
  });
}

const subsMissing = (l) => `<span class="tag miss">${esc(l.name)} subtitles missing</span>`;
async function loadSeriesSubs(c, id) {
  try {
    const eps = (await arr("bazarr", "get", "/api/episodes", { query: { "seriesid[]": id } })).data || [];
    let any = false;
    for (const e of eps) {
      const el = $(`[data-subs="${e.sonarrEpisodeId}"]`, c);
      if (el && e.missing_subtitles?.length) { el.innerHTML = e.missing_subtitles.map(subsMissing).join(""); any = true; }
    }
    const b = $('[data-a="subs"]', c); if (b) b.hidden = !any;
  } catch {}
}
async function loadMovieSubs(c, id) {
  try {
    const s = (await arr("bazarr", "get", "/api/movies", { query: { "radarrid[]": id } })).data?.[0];
    const el = $("[data-subs]", c); if (!s || !el) return;
    const tags = [...(s.subtitles || []).map((l) => `<span class="tag">${esc(l.name)}</span>`), ...(s.missing_subtitles || []).map(subsMissing)];
    el.innerHTML = `<div class="section-title">Subtitles</div><div class="meta">${tags.join("") || `<span class="body-s">None</span>`}</div>
      ${s.missing_subtitles?.length ? `<div class="btn-row" style="margin-top:12px"><mdui-button variant="tonal" data-a="subs">${slotIcon("search")}Search subtitles</mdui-button></div>` : ""}`;
  } catch {}
}

function seasonHtml(se, eps, q, open) {
  const st = se.statistics || {};
  const name = se.seasonNumber === 0 ? "Specials" : `Season ${se.seasonNumber}`;
  eps.sort((a, b) => b.episodeNumber - a.episodeNumber);
  return `<div class="season ${open ? "open" : ""}">
    <div class="season-head">
      <div class="grow" data-a="toggle-season" data-season="${se.seasonNumber}">
        <div class="title-m">${name}</div>
        <div class="body-s">${st.episodeFileCount ?? 0}/${st.totalEpisodeCount ?? eps.length} episodes${st.sizeOnDisk ? ` · ${size(st.sizeOnDisk)}` : ""}</div></div>
      <span class="split"><mdui-switch data-a="mon-season" data-season="${se.seasonNumber}" ${se.monitored ? "checked" : ""}></mdui-switch></span>
      <mdui-button-icon class="chev" data-a="toggle-season" data-season="${se.seasonNumber}" aria-label="Episodes">${icon("expand")}</mdui-button-icon>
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
        else tag = ep.monitored ? `<span class="tag miss">Missing</span>` : "";
        if (!ep.monitored) tag += `<span class="tag">Not monitored</span>`;
        return `<div class="ep" data-a="ep" data-ep="${ep.id}"><div class="num">${ep.episodeNumber}</div>
          <div class="grow"><div class="ellipsis">${esc(ep.title || "TBA")}</div><div class="meta">${tag}<span class="body-s">${ep.airDateUtc ? fmtDate(ep.airDateUtc) : ""}</span><span class="subs" data-subs="${ep.id}"></span></div></div>
          <mdui-button-icon data-a="pick-ep" data-ep="${ep.id}" aria-label="Pick release">${icon("list")}</mdui-button-icon>
        </div>`;
      }).join("")}
    </div></div>`;
}

export function openMovie(id) {
  const known = libItem("movies", id);
  const page = openPage(known?.title || "", async (c, page) => {
    preview(page, c, known);
    try {
      const [m, q] = await Promise.all([arr("radarr", "get", `/api/v3/movie/${id}`), loadQueue("radarr")]);
      $("mdui-top-app-bar-title", page.el).textContent = m.title;
      const dl = q[id];
      const status = dl ? `<span class="tag accent" data-hash="${dl.hash}">Downloading ${Math.round(livePct(dl) * 100)}%</span>`
        : m.hasFile ? `<span class="tag ok">On disk</span>`
        : isFuture(m.digitalRelease || m.physicalRelease) ? `<span class="tag">Not released</span>` : `<span class="tag miss">Missing</span>`;
      const f = m.movieFile;
      tintFrom(page.el, poster(m));
      draw(c, `${hero(m, `<div class="body-s">${dots(m.year, m.runtime && `${m.runtime} min`, esc(m.studio || ""))}</div>
            <div class="meta">${status}</div>
            <label class="switch-row"><span class="grow label-l">Monitored</span>
              <mdui-switch data-a="mon" ${m.monitored ? "checked" : ""}></mdui-switch></label>`)}
        <div class="btn-row"><mdui-button variant="tonal" data-a="search">${slotIcon("search")}Auto search</mdui-button>
          <mdui-button variant="outlined" data-a="pick">${slotIcon("list")}${dl || f ? "Change release" : "Pick release"}</mdui-button></div>
        ${overview(m.overview)}
        ${f ? `<div class="section-title">File</div><mdui-card variant="filled" class="card">
          <div class="title-s" style="word-break:break-all">${esc(f.relativePath)}</div>
          <div class="meta"><span class="tag">${esc(f.quality?.quality?.name || "")}</span><span class="tag">${size(f.size)}</span>
            ${(f.languages || []).map((l) => `<span class="tag">${esc(l.name)}</span>`).join("")}</div>
          <div class="btn-row" style="margin-top:12px"><mdui-button variant="text" class="destructive" data-a="del-file">${slotIcon("del")}Delete file</mdui-button></div></mdui-card>` : ""}
        <div data-subs></div>`);
      if (has.bazarr() && f) loadMovieSubs(c, id);
      const act = async (a) => {
        try {
          if (a === "search") { await arr("radarr", "post", "/api/v3/command", { body: { name: "MoviesSearch", movieIds: [id] } }); snack("Searching"); }
          if (a === "pick") openReleases("radarr", { movieId: id }, m.title, null, page);
          if (a === "subs") { await arr("bazarr", "patch", "/api/movies", { query: { radarrid: id, action: "search-missing" } }); snack("Searching subtitles"); }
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
              snack("Movie deleted"); await back(); window.dispatchEvent(new Event("remotarr:library-changed"));
            }
          }
        } catch (err) { fail(err); }
      };
      c.onclick = (e) => { const a = e.target.closest("[data-a]")?.dataset.a; if (a) act(a); };
      $("[data-a=delete]", page.el).onclick = () => act("delete");
      c.onchange = async (e) => {
        if (e.target.dataset.a !== "mon") return;
        try { m.monitored = e.target.checked; await arr("radarr", "put", `/api/v3/movie/${id}`, { body: m }); snack(m.monitored ? "Monitored" : "Unmonitored"); }
        catch (err) { e.target.checked = !e.target.checked; fail(err); }
      };
    } catch (e) { showError(c, "movie", e, () => page.refresh(), { settings: false }); }
  }, deleteAction("movie"));
  return page;
}
