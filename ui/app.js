"use strict";
/* Remotarr: Sonarr/Radarr library + discover, qBittorrent upload, Jellyfin scan.
   All network calls go through Rust commands (src-tauri/src/api.rs). */

const invoke = window.__TAURI__.core.invoke;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// ------------------------------------------------------------------ icons
const P = {
  search: "M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z",
  settings: "M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z",
  back: "M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z",
  check: "M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
  add: "M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z",
  del: "M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z",
  refresh: "M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z",
  download: "M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z",
  upload: "M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z",
  library: "M4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm16-4H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-8 12.5v-9l6 4.5-6 4.5z",
  explore: "M12 10.9c-.61 0-1.1.49-1.1 1.1s.49 1.1 1.1 1.1c.61 0 1.1-.49 1.1-1.1s-.49-1.1-1.1-1.1zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm2.19 12.19L6 18l3.81-8.19L18 6l-3.81 8.19z",
  bookmark: "M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z",
  bookmarkOff: "M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2zm0 15-5-2.18L7 18V5h10v13z",
  expand: "M16.59 8.59 12 13.17 7.41 8.59 6 10l6 6 6-6z",
  list: "M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z",
  movie: "M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z",
  pause: "M6 19h4V5H6v14zm8-14v14h4V5h-4z",
  play: "M8 5v14l11-7z",
  tv: "M21 3H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h5v2h8v-2h5c1.1 0 1.99-.9 1.99-2L23 5c0-1.1-.9-2-2-2zm0 14H3V5h18v12z",
  close: "M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
  checklist: "M22 7h-9v2h9V7zm0 8h-9v2h9v-2zM5.54 11 2 7.46l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41L5.54 11zm0 8L2 15.46l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41L5.54 19z",
  selectAll: "M3 5h2V3c-1.1 0-2 .9-2 2zm0 8h2v-2H3v2zm4 8h2v-2H7v2zM3 9h2V7H3v2zm10-6h-2v2h2V3zm6 0v2h2c0-1.1-.9-2-2-2zM5 21v-2H3c0 1.1.9 2 2 2zm-2-4h2v-2H3v2zM9 3H7v2h2V3zm2 18h2v-2h-2v2zm8-8h2v-2h-2v2zm0 8c1.1 0 2-.9 2-2h-2v2zm0-12h2V7h-2v2zm0 8h2v-2h-2v2zm-4 4h2v-2h-2v2zm0-16h2V3h-2v2zM7 17h10V7H7v10zm2-8h6v6H9V9z",
};
const icon = (name, cls = "i") => `<svg class="${cls}" viewBox="0 0 24 24"><path d="${P[name]}"/></svg>`;
function hydrateIcons(root = document) {
  $$("svg[data-icon]", root).forEach((s) => { s.setAttribute("viewBox", "0 0 24 24"); s.innerHTML = `<path d="${P[s.dataset.icon]}"/>`; });
  $$(".segmented button svg.i:not([data-icon]), .chip svg.i:empty", root).forEach((s) => { s.setAttribute("viewBox", "0 0 24 24"); s.innerHTML = `<path d="${P.check}"/>`; });
}

// ------------------------------------------------------------------ settings
const KEY = "remotarr-settings";
const DEFAULTS = {
  sonarrUrl: "", sonarrKey: "", radarrUrl: "", radarrKey: "",
  qbitUrl: "", qbitUser: "admin", qbitPass: "", jellyfinUrl: "", jellyfinKey: "",
  preferredTracker: "C411", mediaPath: "/data/Media",
  notifyDownloads: true, notifyJellyfin: true,
  // Each service can be turned off; existing setups (no key saved yet) keep everything on.
  sonarrEnabled: true, radarrEnabled: true, qbitEnabled: true, jellyfinEnabled: true,
};
let settings = { ...DEFAULTS };
try { settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch {}
const saveSettings = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {} };
/** Service on in Settings and given a URL. */
const has = {
  sonarr: () => !!(settings.sonarrEnabled && settings.sonarrUrl),
  radarr: () => !!(settings.radarrEnabled && settings.radarrUrl),
  qbit: () => !!(settings.qbitEnabled && settings.qbitUrl),
  jellyfin: () => !!(settings.jellyfinEnabled && settings.jellyfinUrl),
};
// A service that is turned off is sent blank, so Rust refuses any stray call to it.
const cfg = () => ({
  sonarrUrl: settings.sonarrEnabled ? settings.sonarrUrl : "", sonarrKey: settings.sonarrKey,
  radarrUrl: settings.radarrEnabled ? settings.radarrUrl : "", radarrKey: settings.radarrKey,
  qbitUrl: settings.qbitEnabled ? settings.qbitUrl : "", qbitUser: settings.qbitUser, qbitPass: settings.qbitPass,
  jellyfinUrl: settings.jellyfinEnabled ? settings.jellyfinUrl : "", jellyfinKey: settings.jellyfinKey,
});

// Android only (MainActivity.Bridge): the background watcher that posts "download finished" /
// "new on Jellyfin" notifications runs natively, so it gets its own copy of the settings it needs.
const androidApp = window.RemotarrAndroid || null;
function syncWatcher() {
  try {
    const c = cfg();
    androidApp?.configure(JSON.stringify({
      qbitUrl: c.qbitUrl, qbitUser: c.qbitUser, qbitPass: c.qbitPass,
      jellyfinUrl: c.jellyfinUrl, jellyfinKey: c.jellyfinKey,
      notifyDownloads: !!settings.notifyDownloads && has.qbit(), notifyJellyfin: !!settings.notifyJellyfin && has.jellyfin(),
    }));
  } catch (e) { console.warn("watcher", e); }
}

// ------------------------------------------------------------------ API
const call = (cmd, args = {}) => invoke(cmd, { cfg: cfg(), ...args });
function arr(service, method, path, { query, body } = {}) {
  return call("arr", {
    service, method, path,
    query: query ? Object.entries(query).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)]) : null,
    body: body ?? null,
  });
}
const svcOf = (kind) => (kind === "movies" ? "radarr" : "sonarr");
const cache = {};
async function cached(key, fn) { if (!cache[key]) cache[key] = fn().catch((e) => { delete cache[key]; throw e; }); return cache[key]; }

// ------------------------------------------------------------------ helpers
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
function size(b) {
  if (!b) return "0 B";
  const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0;
  while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
  return `${b.toFixed(i >= 3 ? 1 : 0)} ${u[i]}`;
}
const poster = (item) => {
  const img = (item.images || []).find((i) => i.coverType === "poster");
  return img ? img.remoteUrl || "" : item.remotePoster || "";
};
const posterImg = (item, cls = "poster") => {
  const src = poster(item);
  return src ? `<img class="${cls}" loading="lazy" src="${esc(src)}" onerror="this.style.visibility='hidden'">` : `<div class="${cls}"></div>`;
};
const fmtDate = (d) => d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "TBA";
const ageText = (hours) => hours < 24 ? `${Math.round(hours)} h` : `${Math.round(hours / 24)} d`;
const isFuture = (d) => d && new Date(d) > new Date();

let snackTimer;
function snack(text, error = false) {
  const s = $("#snackbar");
  s.textContent = text; s.classList.toggle("error", error); s.classList.add("in");
  clearTimeout(snackTimer); snackTimer = setTimeout(() => s.classList.remove("in"), error ? 5000 : 3000);
}
const fail = (e) => snack(String(e).replace(/^Error: /, ""), true);
const spinner = () => `<div class="spinner"></div>`;
const empty = (ic, text) => `<div class="empty">${icon(ic)}<div>${text}</div></div>`;

function segmented(el, onChange) {
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    $$("button", el).forEach((x) => x.classList.toggle("on", x === b));
    onChange(b.dataset.v);
  });
}

// ------------------------------------------------------------------ overlays (pages, sheets, dialogs)
const stack = []; // {el, close, render?}
function pushOverlay(entry) { stack.push(entry); history.pushState({ depth: stack.length }, ""); document.body.classList.toggle("page-open", stack.some((s) => s.page)); }
const backWaiters = [];
window.addEventListener("popstate", () => {
  const top = stack.pop(); if (top) top.close();
  document.body.classList.toggle("page-open", stack.some((s) => s.page));
  backWaiters.splice(0).forEach((r) => r());
});
/** Close the top overlay; resolves once it is closed. */
const back = () => new Promise((r) => { backWaiters.push(r); history.back(); });

/** Full-screen page with its own app bar. render(el) fills `.content`, and can be re-run with page.refresh(). */
function openPage(title, render, actions = "") {
  const el = document.createElement("section");
  el.className = "page";
  el.innerHTML = `<header class="appbar with-back"><button class="icon-btn" data-a="back">${icon("back")}</button>
    <div class="title-l">${esc(title)}</div>${actions}</header><div class="content">${spinner()}</div>`;
  document.body.appendChild(el);
  el.addEventListener("scroll", () => $(".appbar", el).classList.toggle("scrolled", el.scrollTop > 4));
  $("[data-a=back]", el).onclick = back;
  const page = { el, page: true, refresh: () => render($(".content", el), page), close() { el.classList.remove("in"); setTimeout(() => el.remove(), 260); } };
  pushOverlay(page);
  requestAnimationFrame(() => el.classList.add("in"));
  page.refresh();
  return page;
}

function openSheet(html, bind) {
  const scrim = document.createElement("div"); scrim.className = "scrim";
  const el = document.createElement("div"); el.className = "sheet";
  el.innerHTML = `<div class="handle"></div>${html}`;
  document.body.append(scrim, el); hydrateIcons(el);
  const entry = { el, close() { el.classList.remove("in"); scrim.classList.remove("in"); setTimeout(() => { el.remove(); scrim.remove(); }, 260); } };
  scrim.onclick = back;
  pushOverlay(entry);
  requestAnimationFrame(() => { el.classList.add("in"); scrim.classList.add("in"); });
  bind?.(el);
  return entry;
}

/** Confirm dialog. Resolves to {ok, checked} (checked = optional switch). */
function confirmDialog(title, body, okLabel = "OK", switchLabel = null, danger = false) {
  return new Promise((resolve) => {
    const scrim = document.createElement("div"); scrim.className = "scrim";
    const el = document.createElement("div"); el.className = "dialog";
    el.innerHTML = `<div class="headline-s">${esc(title)}</div><div class="body">${body}</div>
      ${switchLabel ? `<label class="switch-row" style="margin-top:12px"><span class="grow">${esc(switchLabel)}</span>
        <span class="switch"><input type="checkbox" id="dlg-sw"><span></span></span></label>` : ""}
      <div class="actions"><button class="btn text" data-a="no">Cancel</button>
      <button class="btn ${danger ? "danger" : "filled"}" data-a="ok">${esc(okLabel)}</button></div>`;
    document.body.append(scrim, el);
    let result = { ok: false, checked: false };
    const entry = { el, close() { el.classList.remove("in"); scrim.classList.remove("in"); setTimeout(() => { el.remove(); scrim.remove(); }, 220); resolve(result); } };
    pushOverlay(entry);
    requestAnimationFrame(() => { el.classList.add("in"); scrim.classList.add("in"); });
    scrim.onclick = back;
    $("[data-a=no]", el).onclick = back;
    $("[data-a=ok]", el).onclick = () => { result = { ok: true, checked: !!$("#dlg-sw", el)?.checked }; back(); };
  });
}

// ------------------------------------------------------------------ navigation
const titles = { library: "Library", discover: "Discover", downloads: "Downloads", upload: "Upload" };
let currentView = "library";
// ------------------------------------------------------------------ enabled services
/** Library kinds whose service is on. */
const kinds = () => [has.sonarr() && "shows", has.radarr() && "movies"].filter(Boolean);
function visibleViews() {
  const v = [];
  if (kinds().length) v.push("library", "discover");
  if (has.qbit()) v.push("downloads");
  if (has.qbit() || has.jellyfin()) v.push("upload");
  return v;
}
const setSeg = (el, v) => $$("button", el).forEach((b) => b.classList.toggle("on", b.dataset.v === v));
/** Show only what the enabled services can do: tabs, Shows/Movies switches, upload parts. */
function applyServices() {
  const views = visibleViews();
  $$("#navbar button").forEach((b) => (b.hidden = !views.includes(b.dataset.view)));
  const k = kinds();
  for (const el of [$('[data-seg="lib"]'), $('[data-seg="disc"]')]) {
    $$("button", el).forEach((b) => (b.hidden = !k.includes(b.dataset.v)));
    el.hidden = k.length < 2; // a single kind needs no switch
  }
  if (k.length && !k.includes(libKind)) { libKind = k[0]; setSeg($('[data-seg="lib"]'), libKind); }
  if (k.length && !k.includes(discKind)) { setSeg($('[data-seg="disc"]'), k[0]); setDiscKind(k[0]); }
  $("#upload-torrent").hidden = !has.qbit();
  $("#upload-jellyfin").hidden = !has.jellyfin();
  const dests = [has.sonarr() && "tv", has.radarr() && "movies", "direct"].filter(Boolean);
  $$('[data-seg="dest"] button').forEach((b) => (b.hidden = !dests.includes(b.dataset.v)));
  if (!dests.includes(uploadDest)) { uploadDest = "direct"; setSeg($('[data-seg="dest"]'), uploadDest); updateDest(); }
}

function showView(v) {
  const views = visibleViews();
  if (!views.includes(v)) v = views[0] || "library";
  if (v !== "downloads") exitSelect();
  currentView = v;
  $("#btn-select").hidden = v !== "downloads";
  $$("#navbar button").forEach((b) => b.classList.toggle("active", b.dataset.view === v));
  $$(".view").forEach((s) => s.classList.toggle("active", s.id === "view-" + v));
  $("#appbar-title").textContent = titles[v];
  window.scrollTo(0, 0);
  if (v === "library") loadLibrary();
  if (v === "discover") loadTrackerChips();
  if (v === "downloads") { dlKey = ""; tick(); }
}
$("#navbar").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) showView(b.dataset.view); });
window.addEventListener("scroll", () => $("#appbar").classList.toggle("scrolled", window.scrollY > 4));
$("#btn-refresh").innerHTML = icon("refresh");
$("#btn-settings").innerHTML = icon("settings");
$("#btn-select").innerHTML = icon("checklist");
$("#btn-refresh").onclick = () => { for (const k in cache) delete cache[k]; showView(currentView); };
$("#btn-settings").onclick = () => openSettings();

// ================================================================== LIBRARY
let libKind = "shows";
let libItems = [];
let queueMap = {}; // seriesId/movieId/"ep"+episodeId -> {p: 0..1, hash}

async function loadQueue(service) {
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

async function loadLibrary() {
  const list = $("#lib-list");
  if (!kinds().length) {
    list.innerHTML = empty("settings", `Set up Sonarr or Radarr in Settings to see your library.<br><br><button class="btn tonal" onclick="openSettings()">Open settings</button>`);
    return;
  }
  // Show the last known list right away, then refresh it in the background.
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
    if (kind !== libKind) return; // switched to the other kind meanwhile
    libItems = fresh.items; queueMap = fresh.queue;
    renderLibrary();
  } catch (e) {
    if (shown) return fail(e);
    list.innerHTML = empty("settings", esc(String(e)) + `<br><br><button class="btn tonal" onclick="openSettings()">Open settings</button>`);
  }
}

// Last library per kind, kept in localStorage (only the fields the list shows) so
// even a cold start shows it at once.
const LIB_KEY = "remotarr-library";
let libCache = {};
try { libCache = JSON.parse(localStorage.getItem(LIB_KEY) || "{}"); } catch {}
const saveLibCache = () => { try { localStorage.setItem(LIB_KEY, JSON.stringify(libCache)); } catch {} };
const clearLibCache = () => { libCache = {}; localStorage.removeItem(LIB_KEY); };
const slimItem = (i) => ({
  id: i.id, title: i.title, sortTitle: i.sortTitle, year: i.year, status: i.status, monitored: i.monitored,
  statistics: i.statistics && { episodeFileCount: i.statistics.episodeFileCount, episodeCount: i.statistics.episodeCount, sizeOnDisk: i.statistics.sizeOnDisk },
  images: (i.images || []).filter((x) => x.coverType === "poster").map((x) => ({ coverType: x.coverType, remoteUrl: x.remoteUrl })),
  hasFile: i.hasFile, sizeOnDisk: i.sizeOnDisk, movieFile: i.movieFile && { quality: i.movieFile.quality },
  digitalRelease: i.digitalRelease, physicalRelease: i.physicalRelease, inCinemas: i.inCinemas,
});

function renderLibrary() {
  const f = $("#lib-filter").value.trim().toLowerCase();
  const items = libItems.filter((i) => !f || i.title.toLowerCase().includes(f));
  if (!items.length) { $("#lib-list").innerHTML = empty(libKind === "shows" ? "tv" : "movie", f ? "No match" : "Nothing here yet. Add something in Discover."); return; }
  $("#lib-list").innerHTML = `<div class="list">${items.map((i) => {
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
      line = i.hasFile ? `${size(i.sizeOnDisk)} · ${esc(i.movieFile?.quality?.quality?.name || "")}` : (isFuture(i.digitalRelease || i.physicalRelease || i.inCinemas) ? "Not released" : "Missing");
    }
    if (dl) tags += `<span class="tag accent">${icon("download")} <span data-hash="${dl.hash}">Downloading ${Math.round(livePct(dl) * 100)}%</span></span>`;
    if (!i.monitored) tags += `<span class="tag">Unmonitored</span>`;
    return `<button class="row click" data-id="${i.id}">
      ${posterImg(i)}
      <div class="grow"><div class="title-m ellipsis">${esc(i.title)}</div>
        <div class="body-s">${i.year || ""} · ${line}</div>
        ${tags ? `<div class="meta">${tags}</div>` : ""}
        <div class="progress"><span style="width:${Math.round(pct * 100)}%"></span></div></div>
    </button>`;
  }).join("")}</div>`;
  $$(".tag svg", $("#lib-list")).forEach((s) => s.setAttribute("style", "width:14px;height:14px;margin-right:4px"));
}
segmented($('[data-seg="lib"]'), (v) => { libKind = v; $("#lib-filter").value = ""; loadLibrary(); });
$("#lib-filter").addEventListener("input", renderLibrary);
$("#lib-list").addEventListener("click", (e) => {
  const r = e.target.closest(".row[data-id]"); if (!r) return;
  libKind === "shows" ? openSeries(+r.dataset.id) : openMovie(+r.dataset.id);
});

// ------------------------------------------------------------------ series page
function openSeries(id, openSeason = null) {
  const openSeasons = new Set(openSeason != null ? [openSeason] : []);
  const page = openPage("", async (c) => {
    try {
      const [s, eps, q] = await Promise.all([
        arr("sonarr", "get", `/api/v3/series/${id}`),
        arr("sonarr", "get", "/api/v3/episode", { query: { seriesId: id, includeEpisodeFile: true } }),
        loadQueue("sonarr"),
      ]);
      $(".appbar .title-l", page.el).textContent = s.title;
      const st = s.statistics || {};
      const seasons = [...s.seasons].sort((a, b) => b.seasonNumber - a.seasonNumber);
      if (!openSeasons.size && seasons[0]) openSeasons.add(seasons.find((x) => x.seasonNumber > 0)?.seasonNumber ?? seasons[0].seasonNumber);
      c.innerHTML = `
        <div class="hero">${posterImg(s, "poster lg")}
          <div class="grow"><div class="title-l">${esc(s.title)}</div>
            <div class="body-s">${s.year || ""} · ${esc(s.network || "")} · ${esc(s.status || "")}</div>
            <div class="meta"><span class="tag">${st.episodeFileCount ?? 0}/${st.episodeCount ?? 0} episodes</span><span class="tag">${size(st.sizeOnDisk)}</span></div>
            <label class="switch-row"><span class="grow label-l">Monitored</span>
              <span class="switch"><input type="checkbox" data-a="mon-series" ${s.monitored ? "checked" : ""}><span></span></span></label>
          </div></div>
        <div class="btn-row"><button class="btn tonal" data-a="search-all">${icon("search")}Search missing</button>
          <button class="btn outlined" data-a="delete-series">${icon("del")}Delete</button></div>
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
          if (a === "pick-season") openReleases("sonarr", { seriesId: id, seasonNumber: sn }, `${s.title} · Season ${sn}`, null, page);
          if (a === "search-ep") { await arr("sonarr", "post", "/api/v3/command", { body: { name: "EpisodeSearch", episodeIds: [eid] } }); snack("Searching episode"); }
          if (a === "pick-ep") { const ep = eps.find((x) => x.id === eid); openReleases("sonarr", { episodeId: eid }, `${s.title} · S${String(ep.seasonNumber).padStart(2, "0")}E${String(ep.episodeNumber).padStart(2, "0")}`, null, page); }
          if (a === "mon-ep") {
            const ep = eps.find((x) => x.id === eid);
            await arr("sonarr", "put", "/api/v3/episode/monitor", { body: { episodeIds: [eid], monitored: !ep.monitored } });
            page.refresh();
          }
          if (a === "del-file") {
            const ep = eps.find((x) => x.id === eid);
            const r = await confirmDialog("Delete file?", `Episode ${ep.episodeNumber} "${esc(ep.title)}" will be deleted from disk.`, "Delete", null, true);
            if (r.ok) { await arr("sonarr", "delete", `/api/v3/episodefile/${ep.episodeFileId}`); snack("File deleted"); page.refresh(); }
          }
          if (a === "delete-series") {
            const r = await confirmDialog(`Delete ${s.title}?`, "It will be removed from Sonarr.", "Delete", "Also delete files from disk", true);
            if (r.ok) { await arr("sonarr", "delete", `/api/v3/series/${id}`, { query: { deleteFiles: r.checked } }); snack("Show deleted"); await back(); loadLibrary(); }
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

function seasonHtml(se, eps, q, open) {
  const st = se.statistics || {};
  const name = se.seasonNumber === 0 ? "Specials" : `Season ${se.seasonNumber}`;
  eps.sort((a, b) => b.episodeNumber - a.episodeNumber);
  return `<div class="season ${open ? "open" : ""}">
    <div class="season-head">
      <div class="grow" data-a="toggle-season" data-season="${se.seasonNumber}">
        <div class="title-m">${name}</div>
        <div class="body-s">${st.episodeFileCount ?? 0}/${st.totalEpisodeCount ?? eps.length} episodes · ${size(st.sizeOnDisk)}</div></div>
      <label class="switch"><input type="checkbox" data-a="mon-season" data-season="${se.seasonNumber}" ${se.monitored ? "checked" : ""}><span></span></label>
      <button class="icon-btn chev" data-a="toggle-season" data-season="${se.seasonNumber}">${icon("expand")}</button>
    </div>
    <div class="season-body">
      <div class="btn-row" style="padding:0 8px 8px">
        <button class="btn tonal" data-a="search-season" data-season="${se.seasonNumber}">${icon("search")}Auto search</button>
        <button class="btn outlined" data-a="pick-season" data-season="${se.seasonNumber}">${icon("list")}Pick release</button></div>
      ${eps.map((ep) => {
        const dl = q["ep" + ep.id];
        let tag;
        if (dl) tag = `<span class="tag accent" data-hash="${dl.hash}" data-short>${Math.round(livePct(dl) * 100)}%</span>`;
        else if (ep.hasFile) tag = `<span class="tag ok">${icon("check").replace('class="i"', 'class="i" style="width:14px;height:14px;margin-right:2px"')}${esc(ep.episodeFile?.quality?.quality?.name || "On disk")}</span>`;
        else if (isFuture(ep.airDateUtc) || !ep.airDateUtc) tag = `<span class="tag">Upcoming</span>`;
        else tag = ep.monitored ? `<span class="tag warn">Missing</span>` : `<span class="tag">Not monitored</span>`;
        return `<div class="ep"><div class="num">${ep.episodeNumber}</div>
          <div class="grow"><div class="ellipsis">${esc(ep.title || "TBA")}</div><div class="meta">${tag}<span class="body-s">${ep.airDateUtc ? fmtDate(ep.airDateUtc) : ""}</span></div></div>
          <button class="icon-btn ${ep.monitored ? "on" : ""}" data-a="mon-ep" data-ep="${ep.id}" aria-label="Monitor">${icon(ep.monitored ? "bookmark" : "bookmarkOff")}</button>
          ${ep.hasFile ? `<button class="icon-btn" data-a="del-file" data-ep="${ep.id}" aria-label="Delete file">${icon("del")}</button>`
                       : `<button class="icon-btn" data-a="search-ep" data-ep="${ep.id}" aria-label="Search">${icon("search")}</button>`}
          <button class="icon-btn" data-a="pick-ep" data-ep="${ep.id}" aria-label="Pick release">${icon("list")}</button>
        </div>`;
      }).join("")}
    </div></div>`;
}

// ------------------------------------------------------------------ movie page
function openMovie(id) {
  const page = openPage("", async (c) => {
    try {
      const [m, q] = await Promise.all([arr("radarr", "get", `/api/v3/movie/${id}`), loadQueue("radarr")]);
      $(".appbar .title-l", page.el).textContent = m.title;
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
              <span class="switch"><input type="checkbox" data-a="mon" ${m.monitored ? "checked" : ""}><span></span></span></label>
          </div></div>
        <div class="btn-row"><button class="btn tonal" data-a="search">${icon("search")}Auto search</button>
          <button class="btn outlined" data-a="pick">${icon("list")}Pick release</button></div>
        <p class="overview">${esc(m.overview || "")}</p>
        ${f ? `<div class="section-title">File</div><div class="card">
          <div class="title-s" style="word-break:break-all">${esc(f.relativePath)}</div>
          <div class="meta"><span class="tag">${esc(f.quality?.quality?.name || "")}</span><span class="tag">${size(f.size)}</span>
            ${(f.languages || []).map((l) => `<span class="tag">${esc(l.name)}</span>`).join("")}</div>
          <div class="btn-row" style="margin-top:12px"><button class="btn text" data-a="del-file">${icon("del")}Delete file</button></div></div>` : ""}
        <div class="section-title">Danger zone</div>
        <button class="btn outlined" data-a="delete">${icon("del")}Delete movie</button>`;
      c.onclick = async (e) => {
        const a = e.target.closest("[data-a]")?.dataset.a; if (!a || a === "mon") return;
        try {
          if (a === "search") { await arr("radarr", "post", "/api/v3/command", { body: { name: "MoviesSearch", movieIds: [id] } }); snack("Searching"); }
          if (a === "pick") openReleases("radarr", { movieId: id }, m.title, null, page);
          if (a === "del-file") {
            const r = await confirmDialog("Delete file?", esc(f.relativePath), "Delete", null, true);
            if (r.ok) { await arr("radarr", "delete", `/api/v3/moviefile/${f.id}`); snack("File deleted"); page.refresh(); }
          }
          if (a === "delete") {
            const r = await confirmDialog(`Delete ${m.title}?`, "It will be removed from Radarr.", "Delete", "Also delete files from disk", true);
            if (r.ok) { await arr("radarr", "delete", `/api/v3/movie/${id}`, { query: { deleteFiles: r.checked } }); snack("Movie deleted"); await back(); loadLibrary(); }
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

// ------------------------------------------------------------------ release picker (interactive search, filters)
const trackerName = (n) => n.replace(/ \(Prowlarr\)$/, "");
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

function openReleases(service, query, title, tracker = null, parentPage = null) {
  // Active filters ("" = no filter). tracker matches by substring so a preferred tracker like "C411" matches "C411 (Prowlarr)".
  const f = { tracker: tracker ?? settings.preferredTracker ?? "", type: "", res: "" };
  const test = {
    tracker: (r, v) => r.indexer.toLowerCase().includes(v.toLowerCase()),
    type: (r, v) => (v === "pack") === !!r.fullSeason,
    res: (r, v) => resKey(r) === v,
  };
  let hideRejected = false;
  let releases = null;
  /** Releases passing every filter except `skip`, so a row's counts reflect the other rows' choices. */
  const matching = (skip) => releases.filter((r) => (!hideRejected || !r.rejected) &&
    Object.keys(test).every((k) => k === skip || !f[k] || test[k](r, f[k])));
  /** One row of filter chips. Options with no release are hidden; a row with a single option is hidden. */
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
      releases.sort((a, b) => (a.rejected - b.rejected) || ((b.seeders ?? 0) - (a.seeders ?? 0)));
      // If the preferred tracker returned nothing, fall back to all.
      if (f.tracker && !releases.some((r) => test.tracker(r, f.tracker))) f.tracker = "";
    }
    const indexers = [...new Set(releases.map((r) => r.indexer))].sort();
    const shown = matching(null);
    c.innerHTML = `
      ${chipRow("tracker", "All trackers", indexers.map((n) => [n, trackerName(n)]), true)}
      ${chipRow("type", "Packs & episodes", [["pack", "Season packs"], ["ep", "Episodes"]])}
      ${chipRow("res", "Any quality", RESOLUTIONS)}
      <label class="switch-row"><span class="grow body-s">Hide rejected releases</span>
        <span class="switch"><input type="checkbox" id="hide-rej" ${hideRejected ? "checked" : ""}><span></span></span></label>
      ${shown.length ? shown.map((r, i) => `
        <div class="release ${r.rejected ? "rejected" : ""}">
          <div class="title-s">${esc(r.title)}</div>
          <div class="meta">
            <span class="tag accent">${esc(r.quality?.quality?.name || "?")}</span>
            <span class="tag">${size(r.size)}</span>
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
    c.onchange = (e) => { if (e.target.id === "hide-rej") { hideRejected = e.target.checked; page.refresh(); } };
  });
}

// ================================================================== DISCOVER
let discKind = "shows";
let discTracker = null; // null = automatic
let discResults = [];

async function loadTrackerChips() {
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
function setDiscKind(v) {
  discKind = v; discResults = []; $("#disc-list").innerHTML = "";
  $("#disc-query").placeholder = v === "shows" ? "Search a new show" : "Search a new movie";
}
segmented($('[data-seg="disc"]'), (v) => { setDiscKind(v); loadTrackerChips(); });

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

async function openAddSheet(kind, item) {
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

// ================================================================== UPLOAD
let uploadDest = "tv";
let fileBytes = null;
const destHints = {
  tv: "Sonarr imports it into your Shows library (the show must already be in Sonarr).",
  movies: "Radarr imports it into your Movies library (the movie must already be in Radarr).",
  direct: "Downloads straight into a Jellyfin folder, no Sonarr/Radarr. Scan Jellyfin when it's done.",
};
function updateDest() {
  $("#dest-hint").textContent = destHints[uploadDest];
  $("#direct-opts").hidden = uploadDest !== "direct";
  $("#direct-name-wrap").hidden = $("#direct-lib").value !== "Shows";
}
segmented($('[data-seg="dest"]'), (v) => { uploadDest = v; updateDest(); });
$("#direct-lib").addEventListener("change", updateDest);

// guess a show folder name from a torrent name: "L.amour.est.dans.le.pre.2005.S21E19..." -> "L amour est dans le pre"
const guessShow = (n) => n.replace(/\.torrent$/i, "").split(/[ .](S\d{1,2}|(19|20)\d{2}|E\d{2})/i)[0].replace(/[._]/g, " ").trim();

$("#file").addEventListener("change", async (e) => {
  const f = e.target.files[0]; if (!f) return;
  fileBytes = Array.from(new Uint8Array(await f.arrayBuffer()));
  $("#drop-label").textContent = f.name;
  $("#drop").classList.add("has");
  if (!$("#direct-name").value) $("#direct-name").value = guessShow(f.name);
});
$("#magnet").addEventListener("input", () => {
  const m = $("#magnet").value; const dn = /[?&]dn=([^&]+)/.exec(m);
  if (dn && !$("#direct-name").value) $("#direct-name").value = guessShow(decodeURIComponent(dn[1].replace(/\+/g, " ")));
});

$("#btn-upload").addEventListener("click", async () => {
  const magnet = $("#magnet").value.trim();
  if (!fileBytes && !magnet) return snack("Choose a .torrent file or paste a magnet link", true);
  let category = null, savepath = null;
  if (uploadDest === "direct") {
    const lib = $("#direct-lib").value;
    const root = settings.mediaPath.replace(/\/$/, "");
    if (lib === "Shows") {
      const name = $("#direct-name").value.trim().replace(/[\\/:*?"<>|]/g, "");
      if (!name) return snack("Enter the show folder name", true);
      savepath = `${root}/Shows/${name}`;
    } else savepath = `${root}/Movies`;
  } else category = uploadDest;
  const btn = $("#btn-upload"); btn.disabled = true;
  try {
    await call("qbit_add", { torrent: fileBytes, magnet: fileBytes ? null : magnet, category, savepath });
    snack("Added to qBittorrent");
    fileBytes = null; $("#file").value = ""; $("#magnet").value = ""; $("#direct-name").value = "";
    $("#drop-label").textContent = "Choose a .torrent file"; $("#drop").classList.remove("has");
    showView("downloads");
  } catch (err) { fail(err); }
  btn.disabled = false;
});

$("#btn-scan").addEventListener("click", async () => {
  const b = $("#btn-scan"); b.disabled = true;
  try { await call("jellyfin_scan"); $("#scan-status").textContent = `Scan started at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`; snack("Jellyfin is scanning"); }
  catch (err) { fail(err); }
  b.disabled = false;
});

// ================================================================== LIVE qBITTORRENT
// One incremental feed (/sync/maindata) polled every second while something on
// screen needs it: only changes come back, so it stays light.
const qb = { rid: 0, t: {}, server: {}, err: null };
async function qbSync() {
  try {
    const d = await call("qbit", { method: "get", path: "/api/v2/sync/maindata", params: [["rid", String(qb.rid)]] });
    if (d.full_update) qb.t = {};
    for (const [h, part] of Object.entries(d.torrents || {})) qb.t[h] = { ...(qb.t[h] || {}), ...part, hash: h };
    for (const h of d.torrents_removed || []) delete qb.t[h];
    Object.assign(qb.server, d.server_state || {});
    qb.rid = d.rid ?? 0; qb.err = null;
  } catch (e) { qb.err = String(e); qb.rid = 0; }
}
const livePct = (dl) => qb.t[dl.hash]?.progress ?? dl.p;
function updateLive() {
  $$("[data-hash]").forEach((el) => {
    const t = qb.t[el.dataset.hash]; if (!t) return;
    const pct = Math.round(t.progress * 100);
    el.textContent = el.hasAttribute("data-short") ? `${pct}%` : t.progress >= 1 ? "Importing…" : `Downloading ${pct}%`;
  });
}
let ticking = false;
async function tick() {
  if (ticking || document.hidden || !has.qbit()) return;
  if (currentView !== "downloads" && !$("[data-hash]")) return;
  ticking = true;
  await qbSync();
  ticking = false;
  updateLive();
  if (currentView === "downloads") renderDownloads();
}
setInterval(tick, 1000);
document.addEventListener("visibilitychange", tick);

// ================================================================== DOWNLOADS
const isPaused = (t) => /paused|stopped/i.test(t.state);
const isDone = (t) => t.progress >= 1;
const fmtEta = (s) => (s > 0 && s < 8640000) ? (s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.floor(s % 3600 / 60)).padStart(2, "0")}` : `${Math.max(1, Math.round(s / 60))} min`) : "";
const speed = (b) => `${size(b || 0)}/s`;
let dlFilter = "all", dlKey = "";

function dlLine(t) {
  if (/error|missingFiles/i.test(t.state)) return "Error";
  if (isPaused(t)) return isDone(t) ? "Done · paused" : `Paused · ${Math.round(t.progress * 100)}%`;
  if (isDone(t)) return `Done · ↑ ${speed(t.upspeed)}`;
  if (/stalled|meta/i.test(t.state)) return `${Math.round(t.progress * 100)}% · waiting for peers`;
  return `${Math.round(t.progress * 100)}% · ${speed(t.dlspeed)}${fmtEta(t.eta) ? " · " + fmtEta(t.eta) : ""}`;
}

function renderDownloads() {
  const el = $("#dl-view");
  if (qb.err && !Object.keys(qb.t).length) { el.innerHTML = empty("download", esc(qb.err)); dlKey = ""; return; }
  $("#dl-speed").textContent = `↓ ${speed(qb.server.dl_info_speed)}   ↑ ${speed(qb.server.up_info_speed)}`;
  const all = Object.values(qb.t).sort((a, b) => (b.added_on || 0) - (a.added_on || 0));
  const list = all.filter((t) => dlFilter === "all" || (dlFilter === "active" ? !isDone(t) : isDone(t)));
  const key = dlFilter + "|" + list.map((t) => t.hash).join(",");
  if (key !== dlKey) {
    dlKey = key;
    const n = (f) => all.filter(f).length;
    $("#dl-chips").innerHTML = [["all", "All", all.length], ["active", "Active", n((t) => !isDone(t))], ["done", "Done", n(isDone)]]
      .map(([v, l, c]) => `<button class="chip ${dlFilter === v ? "on" : ""}" data-f="${v}">${icon("check")}${l} (${c})</button>`).join("");
    el.innerHTML = list.length ? `<div class="list">${list.map((t) => `
      <button class="row click dl" data-h="${t.hash}">
        <span class="dl-sel">${icon("check")}</span>
        <div class="grow">
          <div class="title-s ellipsis">${esc(t.name)}</div>
          <div class="body-s" data-l></div>
          <div class="progress"><span data-p></span></div>
        </div>
      </button>`).join("")}</div>` : empty("download", "Nothing here");
    // Torrents that left the list (deleted, or hidden by the filter) leave the selection.
    const shown = new Set(list.map((t) => t.hash));
    for (const h of sel) if (!shown.has(h)) sel.delete(h);
    if (selecting && !sel.size && stack[stack.length - 1] === selEntry) exitSelect();
    paintSel();
  }
  for (const t of list) {
    const row = $(`.dl[data-h="${t.hash}"]`, el); if (!row) continue;
    $("[data-l]", row).textContent = dlLine(t);
    $("[data-p]", row).style.width = `${Math.round(t.progress * 100)}%`;
  }
  if (selecting) paintSelBar(); // pause/resume buttons follow the torrents' live state
}

$("#dl-chips").addEventListener("click", (e) => {
  const c = e.target.closest(".chip"); if (!c) return;
  dlFilter = c.dataset.f; dlKey = ""; renderDownloads();
});

// ------------------------------------------------------------------ multi-select
// Long-press a row (or the app bar's select button) to start; tap rows to add/remove.
// Selection mode sits on the overlay stack, so the back gesture leaves it.
const sel = new Set();
let selecting = false, selEntry = null;

function enterSelect(hash) {
  if (selecting) return;
  selecting = true;
  if (hash) sel.add(hash);
  const entry = { close() { if (selEntry !== entry) return; selecting = false; selEntry = null; sel.clear(); paintSel(); } };
  pushOverlay(selEntry = entry);
  paintSel();
}
/** Leave selection mode (no-op when not in it). */
function exitSelect() {
  if (!selecting) return;
  selecting = false;
  paintSel();
  back();
}
function toggleSel(hash) {
  sel.has(hash) ? sel.delete(hash) : sel.add(hash);
  if (!sel.size) return exitSelect();
  paintSel();
}
function paintSel() {
  $("#view-downloads").classList.toggle("selecting", selecting);
  $("#selbar").classList.toggle("in", selecting);
  $$("#dl-view .dl[data-h]").forEach((r) => r.classList.toggle("sel", sel.has(r.dataset.h)));
  paintSelBar();
}
function paintSelBar() {
  const ts = [...sel].map((h) => qb.t[h]).filter(Boolean);
  $("#sel-count").textContent = `${sel.size} selected`;
  $("#sel-pause").hidden = !ts.some((t) => !isPaused(t));
  $("#sel-resume").hidden = !ts.some(isPaused);
}

$("#btn-select").onclick = () => enterSelect(null);
$("#sel-close").onclick = exitSelect;
$("#sel-all").onclick = () => {
  const rows = $$("#dl-view .dl[data-h]").map((r) => r.dataset.h);
  if (rows.every((h) => sel.has(h))) return exitSelect(); // all already selected: tap again to clear
  rows.forEach((h) => sel.add(h)); paintSel();
};
async function selAction(run, done) {
  const hashes = [...sel].join("|");
  try { await run(hashes); snack(done); exitSelect(); qb.rid = 0; tick(); }
  catch (err) { fail(err); }
}
$("#sel-pause").onclick = () => selAction((h) => qbAction("stop", "pause", h), `Paused ${sel.size}`);
$("#sel-resume").onclick = () => selAction((h) => qbAction("start", "resume", h), `Resumed ${sel.size}`);
$("#sel-delete").onclick = async () => {
  const names = [...sel].map((h) => qb.t[h]?.name).filter(Boolean);
  const list = names.slice(0, 5).map((n) => `• ${esc(n)}`).join("<br>") + (names.length > 5 ? `<br>…and ${names.length - 5} more` : "");
  const r = await confirmDialog(`Delete ${sel.size} torrent${sel.size > 1 ? "s" : ""}?`,
    `<div style="word-break:break-word">${list}</div>`, "Delete", "Also delete downloaded files", true);
  if (r.ok) selAction((h) => qbAction("delete", null, h, [["deleteFiles", String(r.checked)]]), `Deleted ${names.length}`);
};

// Long press: 450 ms without moving. The click that follows the release is swallowed.
let pressTimer = null, pressXY = null, swallowClick = false;
const cancelPress = () => { clearTimeout(pressTimer); pressTimer = null; };
$("#dl-view").addEventListener("pointerdown", (e) => {
  swallowClick = false;
  const row = e.target.closest(".dl[data-h]"); if (!row) return;
  pressXY = [e.clientX, e.clientY];
  cancelPress();
  pressTimer = setTimeout(() => {
    pressTimer = null; swallowClick = true;
    navigator.vibrate?.(20);
    selecting ? toggleSel(row.dataset.h) : enterSelect(row.dataset.h);
  }, 450);
});
$("#dl-view").addEventListener("pointermove", (e) => {
  if (pressTimer && Math.hypot(e.clientX - pressXY[0], e.clientY - pressXY[1]) > 10) cancelPress();
});
["pointerup", "pointercancel", "pointerleave"].forEach((ev) => $("#dl-view").addEventListener(ev, cancelPress));
$("#dl-view").addEventListener("contextmenu", (e) => e.preventDefault());

// qBittorrent v5 renamed pause/resume to stop/start: try new, fall back to old.
async function qbAction(newName, oldName, hash, extra = []) {
  const params = [["hashes", hash], ...extra];
  try { await call("qbit", { method: "post", path: `/api/v2/torrents/${newName}`, params }); }
  catch (e) { if (!oldName || !/404/.test(String(e))) throw e; await call("qbit", { method: "post", path: `/api/v2/torrents/${oldName}`, params }); }
}

$("#dl-view").addEventListener("click", (e) => {
  if (swallowClick) { swallowClick = false; return; }
  const row = e.target.closest(".dl[data-h]"); if (!row) return;
  if (selecting) return toggleSel(row.dataset.h);
  const t = qb.t[row.dataset.h]; if (!t) return;
  const paused = isPaused(t);
  openSheet(`
    <div class="title-m" style="word-break:break-word">${esc(t.name)}</div>
    <div class="body-s" style="margin-top:4px">${size(t.size)} · ${esc(t.category || "no category")}</div>
    <div class="btn-row" style="margin-top:20px">
      <button class="btn tonal" data-a="toggle">${icon(paused ? "play" : "pause")}${paused ? "Resume" : "Pause"}</button>
      <button class="btn outlined" data-a="delete">${icon("del")}Delete</button>
    </div>`, (el) => {
    el.onclick = async (ev) => {
      const a = ev.target.closest("[data-a]")?.dataset.a; if (!a) return;
      try {
        if (a === "toggle") {
          await (paused ? qbAction("start", "resume", t.hash) : qbAction("stop", "pause", t.hash));
          await back(); snack(paused ? "Resumed" : "Paused");
        }
        if (a === "delete") {
          await back();
          const r = await confirmDialog("Delete torrent?", esc(t.name), "Delete", "Also delete downloaded files", true);
          if (r.ok) { await qbAction("delete", null, t.hash, [["deleteFiles", String(r.checked)]]); snack("Deleted"); }
        }
        qb.rid = 0; tick();
      } catch (err) { fail(err); }
    };
  });
});

// ================================================================== SETTINGS
function openSettings() {
  const f = (k, label, type = "text", ph = "") =>
    `<label class="field"><span>${label}</span><input data-k="${k}" type="${type}" value="${esc(settings[k])}" placeholder="${esc(ph)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>`;
  const sw = (k, label, hint) => `<label class="switch-row"><div class="grow"><div class="label-l">${label}</div><div class="body-s">${hint}</div></div>
    <span class="switch"><input type="checkbox" data-k="${k}" ${settings[k] ? "checked" : ""}><span></span></span></label>`;
  /** A service section: on/off switch in its header; its fields fold away when it's off. */
  const svc = (k, name, use, fields) => `<label class="svc-head"><div class="grow"><div class="section-title">${name}</div><div class="body-s">${use}</div></div>
    <span class="switch"><input type="checkbox" data-k="${k}" data-svc ${settings[k] ? "checked" : ""}><span></span></span></label>
    <div class="svc-body" ${settings[k] ? "" : "hidden"}>${fields}</div>`;
  const page = openPage("Settings", (c) => {
    c.innerHTML = `
      <div class="card filled"><div class="title-s">Find your servers</div>
        <div class="body-s" style="margin:4px 0 12px">Search your Wi-Fi for Sonarr, Radarr, qBittorrent and Jellyfin. API keys still have to be entered below.</div>
        <button class="btn filled" id="discover">${icon("search")}Search my network</button>
        <div id="found" style="margin-top:8px"></div>
        <div class="body-s" style="margin:12px 0 8px">Or type your PC's address (home Wi-Fi IP or Tailscale 100.x.x.x) to fill the usual ports.</div>
        <div style="display:flex;gap:8px;align-items:center"><label class="field" style="flex:1;margin:0;--bg-field:var(--surface-container-highest)"><span>PC address</span>
          <input id="host" placeholder="192.168.1.23" inputmode="decimal"></label>
          <button class="btn tonal" id="fill">Fill</button></div></div>
      ${svc("sonarrEnabled", "Sonarr", "Shows", f("sonarrUrl", "URL", "url", "http://192.168.1.23:8989") + f("sonarrKey", "API key", "password"))}
      ${svc("radarrEnabled", "Radarr", "Movies", f("radarrUrl", "URL", "url", "http://192.168.1.23:7878") + f("radarrKey", "API key", "password"))}
      ${svc("qbitEnabled", "qBittorrent", "Downloads and uploads", f("qbitUrl", "URL", "url", "http://192.168.1.23:8080") + f("qbitUser", "Username") + f("qbitPass", "Password", "password"))}
      ${svc("jellyfinEnabled", "Jellyfin", "Library scan and new-episode alerts", f("jellyfinUrl", "URL", "url", "http://192.168.1.23:8096") + f("jellyfinKey", "API key", "password"))}
      <div class="section-title">Preferences</div>
      ${f("preferredTracker", "Preferred tracker (preselected filter)", "text", "C411")}
      ${f("mediaPath", "Media folder as qBittorrent sees it", "text", "/data/Media")}
      <p class="hint">API keys: Sonarr/Radarr → Settings → General. Jellyfin → Dashboard → API Keys.</p>
      <div class="section-title">Notifications</div>
      ${androidApp && !androidApp.notificationsAllowed() ? `<div class="card filled switch-row">
        <div class="grow body-s">Notifications are turned off for Remotarr in Android settings.</div>
        <button class="btn tonal" id="allow-notif">Allow</button></div>` : ""}
      ${sw("notifyDownloads", "Download finished", "When qBittorrent completes a torrent")}
      ${sw("notifyJellyfin", "New on Jellyfin", "When episodes or movies are added to your library")}
      <p class="hint">${androidApp
        ? "Remotarr checks every 30 s, even when closed, and shows a silent notification while it does (you can swipe it away). While the phone sleeps, alerts can come late."
        : "Notifications work in the Android app."}</p>
      <div class="btn-row" style="margin-top:16px"><button class="btn filled" id="save">Save</button><button class="btn outlined" id="test">Test connections</button></div>
      <div id="test-out" class="list" style="margin-top:12px"></div>`;
    const set = (k, v) => { $(`[data-k="${k}"]`, c).value = v; };
    $("#fill", c).onclick = () => {
      const h = $("#host", c).value.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, ""); if (!h) return;
      set("sonarrUrl", `http://${h}:8989`); set("radarrUrl", `http://${h}:7878`); set("qbitUrl", `http://${h}:8080`); set("jellyfinUrl", `http://${h}:8096`);
    };
    // Found servers fill their service's URL and switch it on (saved with the Save button).
    const useFound = (s) => {
      set(s.service + "Url", s.url);
      const on = $(`[data-k="${s.service}Enabled"]`, c);
      on.checked = true; on.closest(".svc-head").nextElementSibling.hidden = false;
    };
    $("#discover", c).onclick = async () => {
      const b = $("#discover", c), out = $("#found", c);
      b.disabled = true;
      out.innerHTML = `<div class="progress indeterminate"><span></span></div><div class="body-s" style="margin-top:8px">Searching your network… about 10 seconds.</div>`;
      try {
        const found = await invoke("discover");
        out.innerHTML = found.length ? `<div class="list">${found.map((s, i) => `<div class="row" style="padding:4px 0">
            <div class="grow"><div class="title-s">${esc(s.name)}</div><div class="body-s">${esc(s.url)}</div></div>
            <button class="btn tonal" data-use="${i}">Use</button></div>`).join("")}</div>
          <button class="btn text" id="use-all" style="margin-top:4px">${icon("check")}Use all</button>`
          : `<div class="body-s">Nothing found on this network. Check you're on the same Wi-Fi as your server, or fill in the address below.</div>`;
        out.onclick = (e) => {
          const one = e.target.closest("[data-use]");
          const picked = one ? [found[+one.dataset.use]]
            : e.target.closest("#use-all") ? found.filter((s, i) => found.findIndex((x) => x.service === s.service) === i) : [];
          if (!picked.length) return;
          picked.forEach(useFound);
          snack(`Filled ${picked.map((s) => s.name.split(" ")[0]).join(", ")}. Add the API keys, then Save.`);
        };
      } catch (err) { out.innerHTML = `<div class="body-s error-text">${esc(String(err).replace(/^Error: /, ""))}</div>`; }
      b.disabled = false;
    };
    const read = () => {
      $$("[data-k]", c).forEach((i) => (settings[i.dataset.k] = i.type === "checkbox" ? i.checked : i.value.trim()));
      saveSettings(); syncWatcher(); clearLibCache(); for (const k in cache) delete cache[k];
      applyServices(); showView(currentView); // tabs follow the services that are on
    };
    c.onchange = (e) => {
      if (e.target.matches("[data-svc]")) e.target.closest(".svc-head").nextElementSibling.hidden = !e.target.checked;
    };
    $("#save", c).onclick = () => { read(); snack("Saved"); };
    $("#allow-notif", c)?.addEventListener("click", () => androidApp.openNotificationSettings());
    $("#test", c).onclick = async () => {
      read();
      const out = $("#test-out", c);
      const checks = [
        ["Sonarr", "sonarrEnabled", () => arr("sonarr", "get", "/api/v3/system/status").then((s) => "v" + s.version)],
        ["Radarr", "radarrEnabled", () => arr("radarr", "get", "/api/v3/system/status").then((s) => "v" + s.version)],
        ["qBittorrent", "qbitEnabled", () => call("qbit", { method: "get", path: "/api/v2/app/version" }).then((v) => String(v))],
        ["Jellyfin", "jellyfinEnabled", () => call("jellyfin_ping")],
      ];
      out.innerHTML = checks.map(([n, k]) => `<div class="row" data-n="${n}"><span class="status-dot"></span><div class="grow"><div class="title-s">${n}</div>
        <div class="body-s">${settings[k] ? "Testing…" : "Turned off"}</div></div></div>`).join("");
      await Promise.all(checks.filter(([, k]) => settings[k]).map(async ([n, , fn]) => {
        const row = $(`[data-n="${n}"]`, out);
        try { const r = await fn(); $(".status-dot", row).classList.add("ok"); $(".body-s", row).textContent = r; }
        catch (err) { $(".status-dot", row).classList.add("bad"); $(".body-s", row).textContent = String(err); }
      }));
    };
  });
  return page;
}
window.openSettings = openSettings;

// ================================================================== start
hydrateIcons();
updateDest();
applyServices();
// A tapped notification opens its tab (cold start: asked here; app already open: remotarrOpen).
window.remotarrOpen = (v) => { if (titles[v]) showView(v); };
const launchView = androidApp?.takeLaunchView?.() || "";
showView(titles[launchView] ? launchView : "library"); // falls back to the first tab that's on
if (!Object.values(has).some((h) => h())) openSettings();
syncWatcher();
