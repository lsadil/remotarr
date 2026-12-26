import { invoke, load, save, CUSTOM_COLORS } from "./core.js";

const KEY = "remotarr-settings";
const DEFAULTS = {
  sonarrUrl: "", sonarrKey: "", radarrUrl: "", radarrKey: "",
  qbitUrl: "", qbitUser: "admin", qbitPass: "", jellyfinUrl: "", jellyfinKey: "", bazarrUrl: "", bazarrKey: "",
  preferredTracker: "", mediaPath: "",
  notifyDownloads: true, notifyJellyfin: true, amoled: false,
  sonarrEnabled: true, radarrEnabled: true, qbitEnabled: true, jellyfinEnabled: true, bazarrEnabled: true,
};
export let settings = { ...DEFAULTS };
const saved = load(KEY, null);
// installs from before 0.6.0 relied on these as defaults
settings = { ...DEFAULTS, ...(saved && { preferredTracker: "C411", mediaPath: "/data/Media", ...saved }) };
export const applyTheme = () => document.documentElement.classList.toggle("amoled", !!settings.amoled);
applyTheme();
document.documentElement.style.setProperty("--font-scale", window.RemotarrAndroid?.fontScale?.() || 1);
const accent = window.RemotarrAndroid?.accentColor?.();
mdui.setColorScheme(accent || "#6750A4", { customColors: CUSTOM_COLORS });
export const saveSettings = () => save(KEY, settings);
export const has = {
  sonarr: () => !!(settings.sonarrEnabled && settings.sonarrUrl),
  radarr: () => !!(settings.radarrEnabled && settings.radarrUrl),
  qbit: () => !!(settings.qbitEnabled && settings.qbitUrl),
  jellyfin: () => !!(settings.jellyfinEnabled && settings.jellyfinUrl),
  bazarr: () => !!(settings.bazarrEnabled && settings.bazarrUrl),
};
const cfg = () => ({
  sonarrUrl: settings.sonarrEnabled ? settings.sonarrUrl : "", sonarrKey: settings.sonarrKey,
  radarrUrl: settings.radarrEnabled ? settings.radarrUrl : "", radarrKey: settings.radarrKey,
  qbitUrl: settings.qbitEnabled ? settings.qbitUrl : "", qbitUser: settings.qbitUser, qbitPass: settings.qbitPass,
  jellyfinUrl: settings.jellyfinEnabled ? settings.jellyfinUrl : "", jellyfinKey: settings.jellyfinKey,
  bazarrUrl: settings.bazarrEnabled ? settings.bazarrUrl : "", bazarrKey: settings.bazarrKey,
});

export const androidApp = window.RemotarrAndroid || null;
export function syncWatcher() {
  try {
    const c = cfg();
    androidApp?.configure(JSON.stringify({
      qbitUrl: c.qbitUrl, qbitUser: c.qbitUser, qbitPass: c.qbitPass,
      jellyfinUrl: c.jellyfinUrl, jellyfinKey: c.jellyfinKey,
      notifyDownloads: !!settings.notifyDownloads && has.qbit(), notifyJellyfin: !!settings.notifyJellyfin && has.jellyfin(),
    }));
  } catch (e) { console.warn("watcher", e); }
}

export const call = (cmd, args = {}) => invoke(cmd, { cfg: cfg(), ...args });
export const rescanJellyfin = () => { if (has.jellyfin()) call("jellyfin_scan").catch(() => {}); };
export function arr(service, method, path, { query, body } = {}) {
  return call("arr", {
    service, method, path,
    query: query ? Object.entries(query).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)]) : null,
    body: body ?? null,
  });
}
export const categories = [];
export const cache = {};
export async function cached(key, fn) { if (!cache[key]) cache[key] = fn().catch((e) => { delete cache[key]; throw e; }); return cache[key]; }

export let currentView = "library";
export const setCurrentView = (v) => { currentView = v; };
export const kinds = () => categories.filter((c) => has[c.service]?.()).map((c) => c.id);
export function visibleViews() {
  const v = [];
  if (kinds().length) v.push("library", "discover", "activity");
  if (has.qbit()) v.push("downloads");
  v.push("settings");
  return v;
}
