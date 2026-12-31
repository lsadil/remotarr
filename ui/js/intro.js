import { invoke, $, $$, esc, slotIcon, icon } from "./core.js";
import { settings, saveSettings, syncWatcher } from "./state.js";
import { openPage, back } from "./overlays.js";
import { applyServices, showView } from "./nav.js";
import { testConnections, openSettingsPage, keyFields, bindSignIn } from "./settings-page.js";
import { clearLibCache } from "./library.js";

const SERVICES = [
  { id: "sonarr", name: "Sonarr", port: 8989, hint: "Sonarr → Settings → General" },
  { id: "radarr", name: "Radarr", port: 7878, hint: "Radarr → Settings → General" },
  { id: "qbit", name: "qBittorrent", port: 8080 },
  { id: "jellyfin", name: "Jellyfin", port: 8096, hint: "Jellyfin → Dashboard → API Keys" },
  { id: "bazarr", name: "Bazarr", port: 6767, hint: "Bazarr → Settings → General" },
];

async function finish(then) {
  settings.onboarded = true;
  saveSettings();
  syncWatcher();
  clearLibCache();
  applyServices();
  await back();
  then?.();
}

export function openIntro() {
  let step = "welcome", found = null, searches = 0, page;
  const go = (s) => { step = s; page.refresh(); page.el.scrollTop = 0; };

  const STEPS = {
    welcome(c) {
      c.innerHTML = `<div class="intro">${icon("library", "i intro-icon")}
        <div class="title-l">Welcome to Remotarr</div>
        <p class="body-m">Browse and add shows and movies, follow downloads and get alerts, all from your home server.</p>
        <p class="body-s">It works with Sonarr, Radarr, qBittorrent, Jellyfin and Bazarr on your network. Let's find them.</p>
        <div class="intro-actions"><mdui-button variant="filled" data-a="start">Get started</mdui-button>
          <mdui-button variant="text" data-a="manual">I'll set it up myself</mdui-button></div></div>`;
      c.onclick = (e) => {
        const a = e.target.closest("[data-a]")?.dataset.a;
        if (a === "start") go("search");
        if (a === "manual") finish(() => openSettingsPage("servers"));
      };
    },

    async search(c) {
      const list = () => found?.length ? `<div class="list">${found.map((s, i) => `<div class="fs-row" data-i="${i}">
          <mdui-checkbox checked data-pick="${i}"></mdui-checkbox><div class="grow"><div class="title-s">${esc(s.name)}</div><div class="body-s">${esc(s.url)}</div></div></div>`).join("")}</div>`
        : `<p class="body-s">Nothing found. Make sure the phone is on the same Wi-Fi as your server, or enter its address below.</p>`;
      c.innerHTML = `<div class="intro"><div class="title-l">Find your servers</div>
        <div id="intro-found">${found ? list() : `<mdui-linear-progress></mdui-linear-progress><p class="body-s">Searching your network… about 10 seconds.</p>`}</div>
        <div class="field-row" style="margin-top:16px"><mdui-text-field id="intro-host" variant="outlined" label="Or your PC's address" placeholder="192.168.1.23" inputmode="decimal"></mdui-text-field>
          <mdui-button variant="tonal" data-a="fill">Use</mdui-button></div>
        <div class="intro-actions"><mdui-button variant="filled" data-a="next" ${found?.length ? "" : "disabled"}>Continue</mdui-button>
          <mdui-button variant="text" data-a="again">Search again</mdui-button></div></div>`;
      c.onclick = (e) => {
        const row = e.target.closest(".fs-row");
        if (row) { const b = $("[data-pick]", row); b.checked = !b.checked; return; }
        const a = e.target.closest("[data-a]")?.dataset.a;
        if (a === "again") { found = null; go("search"); }
        if (a === "fill") {
          const h = $("#intro-host", c).value.trim().replace(/^https?:\/\//, "").replace(/[:/].*$/, ""); if (!h) return;
          found = SERVICES.map((s) => ({ service: s.id, name: s.name, url: `http://${h}:${s.port}` }));
          go("search");
        }
        if (a === "next") {
          const picked = new Set($$("[data-pick]", c).filter((b) => b.checked).map((b) => found[+b.dataset.pick].service));
          for (const s of SERVICES) {
            const hit = found.find((f) => f.service === s.id && picked.has(s.id));
            settings[s.id + "Enabled"] = !!hit;
            if (hit) settings[s.id + "Url"] = hit.url;
          }
          saveSettings();
          go("keys");
        }
      };
      if (found) return;
      const search = ++searches, stale = () => found || search !== searches;
      try {
        const all = await invoke("discover");
        if (stale()) return;
        found = all.filter((s, i) => all.findIndex((x) => x.service === s.service) === i);
      } catch { if (stale()) return; found = []; }
      if (step === "search") go("search");
    },

    keys(c) {
      const on = SERVICES.filter((s) => settings[s.id + "Enabled"]);
      c.innerHTML = `<div class="intro"><div class="title-l">Connect</div>
        <p class="body-s">Remotarr needs a key or login for each service. Keys stay on this phone.</p>
        ${on.map((s) => `<div class="section-title">${s.name}</div>${keyFields({ id: s.id, keyHint: s.hint && `API key: ${s.hint}` })}`).join("")}
        <div class="intro-actions"><mdui-button variant="filled" data-a="test">${slotIcon("check")}Test and finish</mdui-button>
          <mdui-button variant="text" data-a="back">Back</mdui-button></div>
        <div id="intro-test" class="list" style="margin-top:12px"></div></div>`;
      bindSignIn(c, (id) => settings[id + "Url"], () => { $$("[data-k]", c).forEach((i) => (settings[i.dataset.k] = i.value.trim())); saveSettings(); });
      c.onclick = async (e) => {
        const a = e.target.closest("[data-a]")?.dataset.a;
        if (a === "back") return go("search");
        if (a === "done") return finish(() => showView("library"));
        if (a !== "test") return;
        $$("[data-k]", c).forEach((i) => (settings[i.dataset.k] = i.value.trim()));
        saveSettings();
        const b = e.target.closest("[data-a]"); b.disabled = true;
        const ok = await testConnections($("#intro-test", c));
        b.disabled = false;
        $(".intro-actions", c).innerHTML = ok
          ? `<mdui-button variant="filled" data-a="done">${slotIcon("check")}Done</mdui-button>`
          : `<mdui-button variant="filled" data-a="test">Test again</mdui-button><mdui-button variant="text" data-a="done">Continue anyway</mdui-button>`;
      };
    },
  };
  page = openPage("", (c) => STEPS[step](c), "", { pull: false });
}
