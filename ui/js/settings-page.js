import { invoke, $, $$, esc, snack, segmented, slotIcon, fold, fail } from "./core.js";
import { settings, saveSettings, androidApp, syncWatcher, call, arr, cache, applyTheme, has } from "./state.js";
import { applyServices, showView, registerView } from "./nav.js";
import { openPage } from "./overlays.js";
import { clearLibCache } from "./library.js";

const REPO = "https://github.com/lsadil/remotarr";
const SERVICES = [
  { id: "sonarr", name: "Sonarr", use: "Shows", port: 8989, keyHint: "API key: Sonarr → Settings → General" },
  { id: "radarr", name: "Radarr", use: "Movies", port: 7878, keyHint: "API key: Radarr → Settings → General" },
  { id: "qbit", name: "qBittorrent", use: "Downloads and uploads", port: 8080 },
  { id: "jellyfin", name: "Jellyfin", use: "Library scan and new-episode alerts", port: 8096, keyHint: "API key: Jellyfin → Dashboard → API Keys" },
];

const field = (k, label, type = "text", ph = "") =>
  `<mdui-text-field variant="outlined" data-k="${k}" label="${label}" type="${type}" value="${esc(settings[k])}" placeholder="${esc(ph)}" autocomplete="off" autocapitalize="off" spellcheck="false" ${type === "password" ? "toggle-password" : ""}></mdui-text-field>`;
const toggle = (k, label, hint) => `<label class="switch-row"><div class="grow"><div class="label-l">${label}</div><div class="body-s">${hint}</div></div>
  <mdui-switch data-k="${k}" ${settings[k] ? "checked" : ""}></mdui-switch></label>`;
const summary = (id, url = settings[id + "Url"], on = settings[id + "Enabled"]) => !on ? "Turned off" : url ? esc(url) : "Not set up";
export const openUrl = (url) => (androidApp ? androidApp.openUrl(url) : window.open(url, "_blank"));

function store(c, after) {
  $$("[data-k]", c).forEach((i) => (settings[i.dataset.k] = i.tagName === "MDUI-SWITCH" ? i.checked : i.value.trim()));
  saveSettings();
  after?.();
  describe();
}
const storeServers = (c) => store(c, () => { syncWatcher(); clearLibCache(); for (const k in cache) delete cache[k]; applyServices(); });

function serversPage(c) {
  c.innerHTML = `
    ${fold("Find servers", "Search your network or enter your PC's address", `
      <mdui-segmented-button-group id="setup-mode" selects="single" value="auto" full-width required>
        <mdui-segmented-button value="auto">Automatic</mdui-segmented-button>
        <mdui-segmented-button value="manual">Manual</mdui-segmented-button></mdui-segmented-button-group>
      <div data-mode="auto">
        <p class="body-s" style="margin:0 0 12px">Looks for Sonarr, Radarr, qBittorrent and Jellyfin on your Wi-Fi. API keys still have to be entered.</p>
        <mdui-button variant="filled" id="discover">${slotIcon("search")}Search my network</mdui-button>
        <div id="found" style="margin-top:8px"></div></div>
      <div data-mode="manual" hidden>
        <p class="body-s" style="margin:0 0 12px">Your PC's address (home Wi-Fi IP or Tailscale 100.x.x.x) fills all four URLs with the usual ports.</p>
        <div class="field-row"><mdui-text-field id="host" variant="outlined" label="PC address" placeholder="192.168.1.23" inputmode="decimal"></mdui-text-field>
          <mdui-button variant="tonal" id="fill">Fill</mdui-button></div></div>`, { id: "setup", open: !SERVICES.some((s) => settings[s.id + "Url"]) })}
    <div class="section-title">Services</div>
    ${SERVICES.map((s) => fold(s.name, summary(s.id),
      `<p class="body-s" style="margin:0 0 4px">${s.use}</p>
       ${field(s.id + "Url", "URL", "url", `http://192.168.1.23:${s.port}`)}
       ${s.id === "qbit" ? field("qbitUser", "Username") + field("qbitPass", "Password", "password") : field(s.id + "Key", "API key", "password")}
       ${s.keyHint ? `<p class="hint" style="margin-left:4px">${s.keyHint}</p>` : ""}`,
      { id: s.id, extra: `<mdui-switch data-k="${s.id}Enabled" data-svc="${s.id}" ${settings[s.id + "Enabled"] ? "checked" : ""}></mdui-switch>` })).join("")}
    <div class="btn-row" style="margin-top:16px"><mdui-button variant="tonal" id="test">${slotIcon("check")}Test connections</mdui-button></div>
    <div id="test-out" class="list" style="margin-top:12px"></div>`;

  const foldEl = (id) => $(`[data-fold="${id}"]`, c);
  const refreshSummary = (id) => {
    $("[data-sum]", foldEl(id)).innerHTML = summary(id, $(`[data-k="${id}Url"]`, c).value.trim(), $(`[data-k="${id}Enabled"]`, c).checked);
  };
  c.addEventListener("input", (e) => {
    const id = /^(\w+)Url$/.exec(e.target.dataset.k || "")?.[1];
    if (id && foldEl(id)) refreshSummary(id);
  });
  c.onchange = (e) => {
    if (!e.target.dataset.k) return;
    const id = e.target.dataset.svc;
    if (id) {
      refreshSummary(id);
      foldEl(id).classList.toggle("open", e.target.checked && !$(`[data-k="${id}Url"]`, c).value.trim());
    }
    storeServers(c);
  };
  segmented($("#setup-mode", c), (v) => $$("[data-mode]", c).forEach((el) => (el.hidden = el.dataset.mode !== v)));

  const set = (k, v) => { $(`[data-k="${k}"]`, c).value = v; };
  $("#fill", c).onclick = () => {
    const h = $("#host", c).value.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, ""); if (!h) return;
    SERVICES.forEach((s) => {
      set(s.id + "Url", `http://${h}:${s.port}`); refreshSummary(s.id);
      if ($(`[data-k="${s.id}Enabled"]`, c).checked) foldEl(s.id).classList.add("open");
    });
    storeServers(c);
    snack("Filled. Add the API keys.");
  };
  const useFound = (s) => {
    set(s.service + "Url", s.url);
    $(`[data-k="${s.service}Enabled"]`, c).checked = true;
    refreshSummary(s.service);
    foldEl(s.service).classList.add("open");
  };
  $("#discover", c).onclick = async () => {
    const b = $("#discover", c), out = $("#found", c);
    b.disabled = true;
    out.innerHTML = `<mdui-linear-progress></mdui-linear-progress><div class="body-s" style="margin-top:8px">Searching your network… about 10 seconds.</div>`;
    try {
      const found = await invoke("discover");
      out.innerHTML = found.length ? `<div class="list">${found.map((s, i) => `<div class="row" style="padding:4px 0">
          <div class="grow"><div class="title-s">${esc(s.name)}</div><div class="body-s">${esc(s.url)}</div></div>
          <mdui-button variant="tonal" data-use="${i}">Use</mdui-button></div>`).join("")}</div>
        <mdui-button variant="text" id="use-all" style="margin-top:4px">${slotIcon("check")}Use all</mdui-button>`
        : `<div class="body-s">Nothing found on this network. Check you're on the same Wi-Fi as your server, or switch to Manual.</div>`;
      out.onclick = (e) => {
        const one = e.target.closest("[data-use]");
        const picked = one ? [found[+one.dataset.use]]
          : e.target.closest("#use-all") ? found.filter((s, i) => found.findIndex((x) => x.service === s.service) === i) : [];
        if (!picked.length) return;
        picked.forEach(useFound);
        storeServers(c);
        snack(`Filled ${picked.map((s) => s.name.split(" ")[0]).join(", ")}. Add the API keys.`);
      };
    } catch (err) { out.innerHTML = `<div class="body-s error-text">${esc(String(err).replace(/^Error: /, ""))}</div>`; }
    b.disabled = false;
  };
  $("#test", c).onclick = () => { storeServers(c); testConnections($("#test-out", c)); };
}

export async function testConnections(out) {
  const checks = [
    ["Sonarr", "sonarrEnabled", () => arr("sonarr", "get", "/api/v3/system/status").then((s) => "v" + s.version)],
    ["Radarr", "radarrEnabled", () => arr("radarr", "get", "/api/v3/system/status").then((s) => "v" + s.version)],
    ["qBittorrent", "qbitEnabled", () => call("qbit", { method: "get", path: "/api/v2/app/version" }).then((v) => String(v))],
    ["Jellyfin", "jellyfinEnabled", () => call("jellyfin_ping")],
  ];
  out.innerHTML = checks.map(([n, k]) => `<div class="row" data-n="${n}"><span class="status-dot"></span><div class="grow"><div class="title-s">${n}</div>
    <div class="body-s">${settings[k] ? "Testing…" : "Turned off"}</div></div></div>`).join("");
  const results = await Promise.all(checks.filter(([, k]) => settings[k]).map(async ([n, , fn]) => {
    const row = $(`[data-n="${n}"]`, out);
    try { const r = await fn(); $(".status-dot", row).classList.add("ok"); $(".body-s", row).textContent = r; return true; }
    catch (err) { $(".status-dot", row).classList.add("bad"); $(".body-s", row).textContent = String(err); return false; }
  }));
  return results.every(Boolean);
}

function libraryPage(c) {
  c.innerHTML = `
    ${field("preferredTracker", "Preferred tracker (preselected filter)", "text", "e.g. the indexer you use most")}
    ${field("mediaPath", "Media folder as qBittorrent sees it", "text", "e.g. /data/Media")}
    <p class="hint">The media folder is used when a torrent is added straight to a folder instead of through Sonarr or Radarr.</p>
    ${has.jellyfin() ? `<div class="section-title">Jellyfin</div>
    <mdui-card variant="filled" class="card switch-row">
      <div class="grow"><div class="title-s">Scan library</div><div class="body-s" id="scan-status">Makes Jellyfin find new files now</div></div>
      <mdui-button id="btn-scan" variant="tonal">Scan</mdui-button></mdui-card>` : ""}`;
  c.onchange = (e) => e.target.dataset.k && store(c);
  $("#btn-scan", c)?.addEventListener("click", async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try { await call("jellyfin_scan"); $("#scan-status", c).textContent = `Scan started at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`; snack("Jellyfin is scanning"); }
    catch (err) { fail(err); }
    b.disabled = false;
  });
}

function notificationsPage(c) {
  c.innerHTML = `
    ${androidApp && !androidApp.notificationsAllowed() ? `<mdui-card variant="filled" class="card switch-row">
      <div class="grow body-s">Notifications are turned off for Remotarr in Android settings.</div>
      <mdui-button variant="tonal" id="allow-notif">Allow</mdui-button></mdui-card>` : ""}
    ${toggle("notifyDownloads", "Download finished", "When qBittorrent completes a torrent")}
    ${toggle("notifyJellyfin", "New on Jellyfin", "When episodes or movies are added to your library")}
    <p class="hint">${androidApp
      ? "Remotarr checks every 30 s, even when closed, and shows a silent notification while it does (you can swipe it away). While the phone sleeps, alerts can come late."
      : "Notifications work in the Android app."}</p>`;
  c.onchange = (e) => e.target.dataset.k && store(c, syncWatcher);
  $("#allow-notif", c)?.addEventListener("click", () => androidApp.openNotificationSettings());
}

function appearancePage(c) {
  c.innerHTML = toggle("amoled", "Pure black", "Black backgrounds in dark mode, for AMOLED screens")
    + `<p class="hint">Colors follow your phone's wallpaper (Material You) and its light or dark mode.</p>`;
  c.onchange = (e) => e.target.dataset.k && store(c, applyTheme);
}

async function aboutPage(c) {
  const version = await window.__TAURI__?.app?.getVersion?.().catch(() => "") || "";
  const link = (url, title, sub) => `<mdui-list-item rounded data-url="${url}">${title}<span slot="description">${sub}</span>${slotIcon("openNew", "end-icon")}</mdui-list-item>`;
  c.innerHTML = `
    <div class="about-head"><div class="title-l">Remotarr</div><div class="body-s">${version ? `Version ${esc(version)}` : ""}</div>
      <p class="body-m">Control Sonarr, Radarr, qBittorrent and Jellyfin from your phone.</p></div>
    <mdui-list>
      ${link(REPO, "Source code", "github.com/lsadil/remotarr")}
      ${link(REPO + "/releases", "Release notes", "What changed in each version")}
      ${link(REPO + "/issues", "Report a problem", "Open an issue on GitHub")}
      ${link(REPO + "/blob/main/LICENSE", "Licence", "GNU GPL v3 or later: free to use, share and change")}
    </mdui-list>
    <p class="hint">Built with Tauri and mdui. Posters and artwork come from TMDB and TheTVDB through Sonarr and Radarr. Remotarr is not affiliated with Sonarr, Radarr, qBittorrent, Jellyfin, TMDB or TheTVDB.</p>`;
  c.onclick = (e) => { const l = e.target.closest("[data-url]"); if (l) openUrl(l.dataset.url); };
}

const SECTIONS = [
  { id: "servers", icon: "dns", title: "Servers", page: serversPage,
    sub: () => { const n = SERVICES.filter((s) => settings[s.id + "Enabled"] && settings[s.id + "Url"]).length; return n ? `${n} of ${SERVICES.length} set up` : "Not set up"; } },
  { id: "library", icon: "folder", title: "Library and downloads", page: libraryPage, sub: () => "Preferred tracker, media folder, Jellyfin scan" },
  { id: "notifications", icon: "bell", title: "Notifications", page: notificationsPage,
    sub: () => [settings.notifyDownloads && "Downloads", settings.notifyJellyfin && "Jellyfin"].filter(Boolean).join(", ") || "Off" },
  { id: "appearance", icon: "palette", title: "Appearance", page: appearancePage, sub: () => (settings.amoled ? "Pure black" : "Wallpaper colors") },
  { id: "about", icon: "info", title: "About", page: aboutPage, sub: () => "Version, source code, credits" },
];

function describe() {
  for (const s of SECTIONS) { const d = $(`[data-desc="${s.id}"]`); if (d) d.textContent = s.sub(); }
}
export const openSettingsPage = (id) => { const s = SECTIONS.find((x) => x.id === id); if (s) openPage(s.title, s.page); };

function renderSettings() {
  const c = $("#view-settings");
  c.innerHTML = `<mdui-list>${SECTIONS.map((s) => `<mdui-list-item rounded data-open="${s.id}">${slotIcon(s.icon)}${s.title}
    <span slot="description" data-desc="${s.id}"></span>${slotIcon("next", "end-icon")}</mdui-list-item>`).join("")}</mdui-list>`;
  describe();
  c.onclick = (e) => { const r = e.target.closest("[data-open]"); if (r) openSettingsPage(r.dataset.open); };
}
export const openSettings = () => { showView("settings"); openSettingsPage("servers"); };
window.openSettings = openSettings;
let drawn = false;
registerView("settings", { title: "Settings", show: () => { if (!drawn) { drawn = true; renderSettings(); } }, refresh: false });
