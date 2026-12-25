import { invoke, $, $$, icon, esc, snack } from "./core.js";
import { settings, saveSettings, androidApp, syncWatcher, call, arr, cache } from "./state.js";
import { openPage } from "./overlays.js";
import { currentView, applyServices, showView } from "./nav.js";
import { clearLibCache } from "./library.js";

// ================================================================== SETTINGS
export function openSettings() {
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
