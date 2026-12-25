import { invoke, $, $$, icon, hydrateIcons, esc, snack, segmented, slotIcon } from "./core.js";
import { settings, saveSettings, androidApp, syncWatcher, call, arr, cache, applyTheme, currentView } from "./state.js";
import { openPage } from "./overlays.js";
import { applyServices, showView } from "./nav.js";
import { clearLibCache } from "./library.js";

const SERVICES = [
  { id: "sonarr", name: "Sonarr", use: "Shows", port: 8989, keyHint: "API key: Sonarr → Settings → General" },
  { id: "radarr", name: "Radarr", use: "Movies", port: 7878, keyHint: "API key: Radarr → Settings → General" },
  { id: "qbit", name: "qBittorrent", use: "Downloads and uploads", port: 8080 },
  { id: "jellyfin", name: "Jellyfin", use: "Library scan and new-episode alerts", port: 8096, keyHint: "API key: Jellyfin → Dashboard → API Keys" },
];

export function openSettings() {
  const f = (k, label, type = "text", ph = "") =>
    `<mdui-text-field variant="outlined" data-k="${k}" label="${label}" type="${type}" value="${esc(settings[k])}" placeholder="${esc(ph)}" autocomplete="off" autocapitalize="off" spellcheck="false" ${type === "password" ? "toggle-password" : ""}></mdui-text-field>`;
  const sw = (k, label, hint) => `<label class="switch-row"><div class="grow"><div class="label-l">${label}</div><div class="body-s">${hint}</div></div>
    <mdui-switch data-k="${k}" ${settings[k] ? "checked" : ""}></mdui-switch></label>`;
  const fold = (id, title, sub, body, open, extra = "") => `<div class="fold ${open ? "open" : ""}" data-fold="${id}">
    <div class="fold-head"><div class="grow"><div class="title-s">${title}</div><div class="body-s ellipsis" data-sum>${sub}</div></div>
      ${extra}<span class="chev">${icon("expand")}</span></div>
    <div class="fold-body">${body}</div></div>`;
  const summary = (id, url = settings[id + "Url"], on = settings[id + "Enabled"]) => !on ? "Turned off" : url ? esc(url) : "Not set up";
  const anySetUp = SERVICES.some((s) => settings[s.id + "Url"]);

  const page = openPage("Settings", (c) => {
    c.innerHTML = `
      ${fold("setup", "Find servers", "Search your network or enter your PC's address", `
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
            <mdui-button variant="tonal" id="fill">Fill</mdui-button></div></div>`, !anySetUp)}

      <div class="section-title">Services</div>
      ${SERVICES.map((s) => fold(s.id, s.name, summary(s.id),
        `<p class="body-s" style="margin:0 0 4px">${s.use}</p>
         ${f(s.id + "Url", "URL", "url", `http://192.168.1.23:${s.port}`)}
         ${s.id === "qbit" ? f("qbitUser", "Username") + f("qbitPass", "Password", "password") : f(s.id + "Key", "API key", "password")}
         ${s.keyHint ? `<p class="hint" style="margin-left:4px">${s.keyHint}</p>` : ""}`,
        false,
        `<mdui-switch data-k="${s.id}Enabled" data-svc="${s.id}" ${settings[s.id + "Enabled"] ? "checked" : ""}></mdui-switch>`)).join("")}

      ${fold("prefs", "Preferences", "Preferred tracker, media folder", `
        ${f("preferredTracker", "Preferred tracker (preselected filter)", "text", "C411")}
        ${f("mediaPath", "Media folder as qBittorrent sees it", "text", "/data/Media")}`, false)}

      <div class="section-title">Appearance</div>
      ${sw("amoled", "Pure black", "Black backgrounds in dark mode, for AMOLED screens")}
      <div class="section-title">Notifications</div>
      ${androidApp && !androidApp.notificationsAllowed() ? `<mdui-card variant="filled" class="card switch-row">
        <div class="grow body-s">Notifications are turned off for Remotarr in Android settings.</div>
        <mdui-button variant="tonal" id="allow-notif">Allow</mdui-button></mdui-card>` : ""}
      ${sw("notifyDownloads", "Download finished", "When qBittorrent completes a torrent")}
      ${sw("notifyJellyfin", "New on Jellyfin", "When episodes or movies are added to your library")}
      <p class="hint">${androidApp
        ? "Remotarr checks every 30 s, even when closed, and shows a silent notification while it does (you can swipe it away). While the phone sleeps, alerts can come late."
        : "Notifications work in the Android app."}</p>
      <div class="btn-row" style="margin-top:16px"><mdui-button variant="filled" id="save">Save</mdui-button><mdui-button variant="outlined" id="test">Test connections</mdui-button></div>
      <div id="test-out" class="list" style="margin-top:12px"></div>`;
    hydrateIcons(c);

    const foldEl = (id) => $(`[data-fold="${id}"]`, c);
    const refreshSummary = (id) => {
      $("[data-sum]", foldEl(id)).innerHTML = summary(id, $(`[data-k="${id}Url"]`, c).value.trim(), $(`[data-k="${id}Enabled"]`, c).checked);
    };
    c.addEventListener("click", (e) => {
      const head = e.target.closest(".fold-head");
      if (head && !e.target.closest("mdui-switch")) head.parentElement.classList.toggle("open");
    });
    c.addEventListener("input", (e) => {
      const id = /^(\w+)Url$/.exec(e.target.dataset.k || "")?.[1];
      if (id && foldEl(id)) refreshSummary(id);
    });
    c.onchange = (e) => {
      if (e.target.dataset.k === "amoled") { settings.amoled = e.target.checked; saveSettings(); applyTheme(); return; }
      const id = e.target.dataset.svc; if (!id) return;
      refreshSummary(id);
      foldEl(id).classList.toggle("open", e.target.checked && !$(`[data-k="${id}Url"]`, c).value.trim());
    };
    segmented($("#setup-mode", c), (v) => $$("[data-mode]", c).forEach((el) => (el.hidden = el.dataset.mode !== v)));

    const set = (k, v) => { $(`[data-k="${k}"]`, c).value = v; };
    $("#fill", c).onclick = () => {
      const h = $("#host", c).value.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, ""); if (!h) return;
      SERVICES.forEach((s) => {
        set(s.id + "Url", `http://${h}:${s.port}`); refreshSummary(s.id);
        if ($(`[data-k="${s.id}Enabled"]`, c).checked) foldEl(s.id).classList.add("open");
      });
      snack("Filled. Add the API keys, then Save.");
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
          snack(`Filled ${picked.map((s) => s.name.split(" ")[0]).join(", ")}. Add the API keys, then Save.`);
        };
      } catch (err) { out.innerHTML = `<div class="body-s error-text">${esc(String(err).replace(/^Error: /, ""))}</div>`; }
      b.disabled = false;
    };
    const read = () => {
      $$("[data-k]", c).forEach((i) => (settings[i.dataset.k] = i.tagName === "MDUI-SWITCH" ? i.checked : i.value.trim()));
      saveSettings(); syncWatcher(); clearLibCache(); for (const k in cache) delete cache[k];
      applyServices(); showView(currentView);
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
$("#btn-settings").onclick = () => openSettings();

