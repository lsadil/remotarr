import { invoke, $, $$, esc, snack, segmented, slotIcon, fold, fail, load, save, briefError } from "./core.js";
import { settings, saveSettings, androidApp, syncWatcher, call, arr, cache, applyTheme, has } from "./state.js";
import { applyServices, showView, registerView } from "./nav.js";
import { openPage } from "./overlays.js";
import { clearLibCache, scanJellyfin } from "./library.js";
import { clearMatches } from "./matches.js";
import { healthPage } from "./health.js";

const REPO = "https://github.com/lsadil/remotarr";
const SERVICES = [
  { id: "sonarr", name: "Sonarr", port: 8989, keyHint: "API key: Sonarr → Settings → General" },
  { id: "radarr", name: "Radarr", port: 7878, keyHint: "API key: Radarr → Settings → General" },
  { id: "qbit", name: "qBittorrent", port: 8080 },
  { id: "jellyfin", name: "Jellyfin", port: 8096, keyHint: "API key: Jellyfin → Dashboard → API Keys" },
  { id: "bazarr", name: "Bazarr", port: 6767, keyHint: "API key: Bazarr → Settings → General" },
];

const field = (k, label, type = "text", ph = "") =>
  `<mdui-text-field variant="outlined" data-k="${k}" label="${label}" type="${type}" value="${esc(settings[k])}" placeholder="${esc(ph)}" autocomplete="off" autocapitalize="off" spellcheck="false" ${type === "password" ? "toggle-password" : ""}></mdui-text-field>`;
const toggle = (k, label) => `<label class="switch-row"><div class="grow label-l">${label}</div>
  <mdui-switch data-k="${k}" ${settings[k] ? "checked" : ""}></mdui-switch></label>`;
const summary = (id, url = settings[id + "Url"], on = settings[id + "Enabled"]) => !on ? "Turned off" : url ? esc(url) : "Not set up";
export const keyFields = (s) => s.id === "qbit" ? field("qbitUser", "Username") + field("qbitPass", "Password", "password")
  : field(s.id + "Key", "API key", "password") + (s.keyHint ? `<p class="hint" style="margin-left:4px">${s.keyHint}</p>` : "")
    + `<div class="sign-in" data-signin="${s.id}" hidden>
        <mdui-text-field variant="outlined" data-u label="Username" autocomplete="off" autocapitalize="off" spellcheck="false"></mdui-text-field>
        <mdui-text-field variant="outlined" data-p label="Password" type="password" toggle-password></mdui-text-field>
        <mdui-button variant="tonal" data-get-key="${s.id}">Sign in</mdui-button></div>
      <mdui-button variant="text" data-show-signin="${s.id}">Sign in with username and password instead</mdui-button>`;

function deviceId() {
  const id = load("remotarr-device", null) || `remotarr-${crypto.randomUUID()}`;
  save("remotarr-device", id);
  return id;
}

export function bindSignIn(c, urlOf, done) {
  if (c._signIn) c.removeEventListener("click", c._signIn);
  c.addEventListener("click", c._signIn = async (e) => {
    const show = e.target.closest("[data-show-signin]");
    if (show) { $(`[data-signin="${show.dataset.showSignin}"]`, c).hidden = false; show.hidden = true; return; }
    const go = e.target.closest("[data-get-key]"); if (!go) return;
    const id = go.dataset.getKey, box = $(`[data-signin="${id}"]`, c);
    go.disabled = true;
    try {
      const { key, admin } = await invoke("sign_in", { service: id, url: urlOf(id), username: $("[data-u]", box).value.trim(), password: $("[data-p]", box).value, device: deviceId() });
      $(`[data-k="${id}Key"]`, c).value = key;
      $("[data-p]", box).value = "";
      box.hidden = true;
      done(id);
      if (admin) snack("Signed in, key saved");
      else snack("Signed in. Library scans and new-item notifications need a Jellyfin admin account.", true);
    } catch (err) { fail(err); }
    go.disabled = false;
  });
}

export const openUrl = (url) => (androidApp ? androidApp.openUrl(url) : window.open(url, "_blank"));

function store(c, after) {
  $$("[data-k]", c).forEach((i) => (settings[i.dataset.k] = i.tagName === "MDUI-SWITCH" ? i.checked : i.value.trim()));
  saveSettings();
  after?.();
}
const storeServers = (c) => store(c, () => { syncWatcher(); clearLibCache(); clearMatches(); for (const k in cache) delete cache[k]; applyServices(); });

function serversPage(c) {
  const row = (s) => `<mdui-list-item rounded data-svc="${s.id}">${s.name}<span slot="description" data-sum="${s.id}">${summary(s.id)}</span>
    <span slot="end-icon" class="split"><mdui-switch data-on="${s.id}" ${settings[s.id + "Enabled"] ? "checked" : ""}></mdui-switch></span></mdui-list-item>`;
  c.innerHTML = `
    ${fold("Find servers", "", `
      <mdui-segmented-button-group id="setup-mode" selects="single" value="auto" full-width required>
        <mdui-segmented-button value="auto">Automatic</mdui-segmented-button>
        <mdui-segmented-button value="manual">Manual</mdui-segmented-button></mdui-segmented-button-group>
      <div data-mode="auto">
        <mdui-button variant="filled" id="discover">${slotIcon("search")}Search my network</mdui-button>
        <div id="found" style="margin-top:8px"></div></div>
      <div data-mode="manual" hidden>
        <div class="field-row"><mdui-text-field id="host" variant="outlined" label="PC address" placeholder="192.168.1.23" inputmode="decimal"></mdui-text-field>
          <mdui-button variant="tonal" id="fill">Fill</mdui-button></div></div>`, { id: "setup", open: !SERVICES.some((s) => settings[s.id + "Url"]) })}
    <mdui-list>${SERVICES.map(row).join("")}</mdui-list>
    <div class="btn-row" style="margin-top:16px"><mdui-button variant="tonal" id="test">${slotIcon("check")}Test connections</mdui-button></div>
    <div id="test-out" class="list" style="margin-top:12px"></div>`;

  const refresh = () => SERVICES.forEach((s) => {
    $(`[data-sum="${s.id}"]`, c).innerHTML = summary(s.id);
    $(`[data-on="${s.id}"]`, c).checked = !!settings[s.id + "Enabled"];
  });
  const apply = () => { storeServers(c); refresh(); };
  const setUrl = (id, url) => { settings[id + "Url"] = url; settings[id + "Enabled"] = true; };

  c.onclick = (e) => {
    if (e.target.closest("mdui-switch")) return;
    const r = e.target.closest("[data-svc]");
    if (r) openPage(SERVICES.find((s) => s.id === r.dataset.svc).name, (pc) => servicePage(pc, r.dataset.svc, refresh));
  };
  c.onchange = (e) => {
    const id = e.target.dataset.on; if (!id) return;
    settings[id + "Enabled"] = e.target.checked;
    apply();
  };
  segmented($("#setup-mode", c), (v) => $$("[data-mode]", c).forEach((el) => (el.hidden = el.dataset.mode !== v)));

  $("#fill", c).onclick = () => {
    const h = $("#host", c).value.trim().replace(/^https?:\/\//, "").replace(/[:/].*$/, ""); if (!h) return;
    SERVICES.forEach((s) => (settings[s.id + "Url"] = `http://${h}:${s.port}`));
    apply();
    snack("Filled. Open each service to add its key.");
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
        e.stopPropagation();
        const one = e.target.closest("[data-use]");
        const picked = one ? [found[+one.dataset.use]]
          : e.target.closest("#use-all") ? found.filter((s, i) => found.findIndex((x) => x.service === s.service) === i) : [];
        if (!picked.length) return;
        picked.forEach((s) => setUrl(s.service, s.url));
        apply();
        snack(`Filled ${picked.map((s) => s.name.split(" ")[0]).join(", ")}. Open each to add its key.`);
      };
    } catch (err) { out.innerHTML = `<div class="body-s error-text">${esc(String(err).replace(/^Error: /, ""))}</div>`; }
    b.disabled = false;
  };
  $("#test", c).onclick = () => testConnections($("#test-out", c));
}

function servicePage(c, id, changed) {
  const s = SERVICES.find((x) => x.id === id);
  c.innerHTML = `
    <label class="switch-row"><div class="grow label-l">Use ${s.name}</div><mdui-switch data-k="${id}Enabled" ${settings[id + "Enabled"] ? "checked" : ""}></mdui-switch></label>
    ${field(id + "Url", "URL", "url", `http://192.168.1.23:${s.port}`)}
    ${keyFields(s)}
    <div class="btn-row" style="margin-top:16px"><mdui-button variant="tonal" data-test>${slotIcon("check")}Test</mdui-button></div>
    <div class="list" data-out style="margin-top:12px"></div>`;
  const save = () => { storeServers(c); changed(); };
  c.onchange = (e) => e.target.dataset.k && save();
  bindSignIn(c, () => $(`[data-k="${id}Url"]`, c).value.trim(), save);
  $("[data-test]", c).onclick = () => { save(); testConnections($("[data-out]", c), s.name); };
}

export async function testConnections(out, only) {
  const checks = [
    ["Sonarr", "sonarr", () => arr("sonarr", "get", "/api/v3/system/status").then((s) => "v" + s.version)],
    ["Radarr", "radarr", () => arr("radarr", "get", "/api/v3/system/status").then((s) => "v" + s.version)],
    ["qBittorrent", "qbit", () => call("qbit", { method: "get", path: "/api/v2/app/version" }).then((v) => String(v))],
    ["Jellyfin", "jellyfin", () => call("jellyfin_ping")],
    ["Bazarr", "bazarr", () => arr("bazarr", "get", "/api/system/status").then((s) => "v" + s.data.bazarr_version)],
  ].filter(([n]) => !only || n === only);
  out.innerHTML = checks.map(([n, id]) => `<div class="row" data-n="${n}"><span class="status-dot"></span><div class="grow"><div class="title-s">${n}</div>
    <div class="body-s">${has[id]() ? "Testing…" : settings[id + "Enabled"] ? "Not set up" : "Turned off"}</div></div></div>`).join("");
  const results = await Promise.all(checks.filter(([, id]) => has[id]()).map(async ([n, , fn]) => {
    const row = $(`[data-n="${n}"]`, out);
    try { const r = await fn(); $(".status-dot", row).classList.add("ok"); $(".body-s", row).textContent = r; return true; }
    catch (err) { $(".status-dot", row).classList.add("bad"); $(".body-s", row).textContent = briefError(err); return false; }
  }));
  return results.every(Boolean);
}

function libraryPage(c) {
  c.innerHTML = `
    ${field("preferredTracker", "Preferred tracker (preselected filter)", "text", "e.g. the indexer you use most")}
    ${field("mediaPath", "Media folder as qBittorrent sees it", "text", "e.g. /data/Media")}
    ${has.jellyfin() ? `<div class="section-title">Jellyfin</div>
    <mdui-card variant="filled" class="card switch-row">
      <div class="grow"><div class="title-s">Scan library</div><div class="body-s" id="scan-status"></div></div>
      <mdui-button id="btn-scan" variant="tonal">Scan</mdui-button></mdui-card>` : ""}`;
  c.onchange = (e) => e.target.dataset.k && store(c);
  $("#btn-scan", c)?.addEventListener("click", async (e) => {
    if (await scanJellyfin(e.currentTarget)) $("#scan-status", c).textContent = `Scan started at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  });
}

function notificationsPage(c) {
  c.innerHTML = `
    ${androidApp && !androidApp.notificationsAllowed() ? `<mdui-card variant="filled" class="card switch-row">
      <div class="grow body-s">Notifications are turned off for Remotarr in Android settings.</div>
      <mdui-button variant="tonal" id="allow-notif">Allow</mdui-button></mdui-card>` : ""}
    ${toggle("notifyDownloads", "Download finished")}
    ${toggle("notifyJellyfin", "New on Jellyfin")}`;
  c.onchange = (e) => e.target.dataset.k && store(c, syncWatcher);
  $("#allow-notif", c)?.addEventListener("click", () => androidApp.openNotificationSettings());
}

function appearancePage(c) {
  c.innerHTML = toggle("amoled", "Pure black");
  c.onchange = (e) => e.target.dataset.k && store(c, applyTheme);
}

async function aboutPage(c) {
  const version = await window.__TAURI__?.app?.getVersion?.().catch(() => "") || "";
  const link = (url, title) => `<mdui-list-item rounded data-url="${url}">${title}${slotIcon("openNew", "end-icon")}</mdui-list-item>`;
  c.innerHTML = `
    <div class="about-head"><div class="title-l">Remotarr</div><div class="body-s">${version ? `Version ${esc(version)}` : ""}</div>
      <p class="body-m">Control Sonarr, Radarr, qBittorrent, Jellyfin and Bazarr from your phone.</p></div>
    <mdui-list>
      ${link(REPO, "Source code on GitHub")}
      ${link(REPO + "/releases", "Release notes")}
      ${link(REPO + "/issues", "Report a problem")}
      ${link(REPO + "/blob/main/LICENSE", "Licence: GNU GPL v3 or later")}
    </mdui-list>
    <p class="hint">Built with Tauri and mdui. Posters and artwork come from TMDB and TheTVDB through Sonarr and Radarr, show suggestions from TVmaze (CC BY-SA). Remotarr is not affiliated with Sonarr, Radarr, qBittorrent, Jellyfin, Bazarr, TMDB, TheTVDB or TVmaze.</p>`;
  c.onclick = (e) => { const l = e.target.closest("[data-url]"); if (l) openUrl(l.dataset.url); };
}

const SECTIONS = [
  { id: "servers", icon: "dns", title: "Servers", page: serversPage },
  { id: "health", icon: "speed", title: "Server health", page: healthPage },
  { id: "library", icon: "folder", title: "Library and downloads", page: libraryPage },
  { id: "notifications", icon: "bell", title: "Notifications", page: notificationsPage },
  { id: "appearance", icon: "palette", title: "Appearance", page: appearancePage },
  { id: "about", icon: "info", title: "About", page: aboutPage },
];

export const openSettingsPage = (id) => { const s = SECTIONS.find((x) => x.id === id); if (s) openPage(s.title, s.page); };

function renderSettings() {
  const c = $("#view-settings");
  c.innerHTML = `<mdui-list>${SECTIONS.map((s) => `<mdui-list-item rounded data-open="${s.id}">${slotIcon(s.icon)}${s.title}
${slotIcon("next", "end-icon")}</mdui-list-item>`).join("")}</mdui-list>`;
  c.onclick = (e) => { const r = e.target.closest("[data-open]"); if (r) openSettingsPage(r.dataset.open); };
}
export const openSettings = () => { showView("settings"); openSettingsPage("servers"); };
window.openSettings = openSettings;
let drawn = false;
registerView("settings", { title: "Settings", show: () => { if (!drawn) { drawn = true; renderSettings(); } }, refresh: false });
