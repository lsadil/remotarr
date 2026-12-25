import { invoke } from "./core.js";

export const KEY = "remotarr-settings";
export const DEFAULTS = {
  sonarrUrl: "", sonarrKey: "", radarrUrl: "", radarrKey: "",
  qbitUrl: "", qbitUser: "admin", qbitPass: "", jellyfinUrl: "", jellyfinKey: "",
  preferredTracker: "C411", mediaPath: "/data/Media",
  notifyDownloads: true, notifyJellyfin: true, amoled: false,
  // true so setups saved before these switches existed keep every service on.
  sonarrEnabled: true, radarrEnabled: true, qbitEnabled: true, jellyfinEnabled: true,
};
export let settings = { ...DEFAULTS };
try { settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch {}
export const applyTheme = () => document.documentElement.classList.toggle("amoled", !!settings.amoled);
applyTheme();
export const saveSettings = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {} };
export const has = {
  sonarr: () => !!(settings.sonarrEnabled && settings.sonarrUrl),
  radarr: () => !!(settings.radarrEnabled && settings.radarrUrl),
  qbit: () => !!(settings.qbitEnabled && settings.qbitUrl),
  jellyfin: () => !!(settings.jellyfinEnabled && settings.jellyfinUrl),
};
// A service that is turned off is sent blank, so Rust refuses any stray call to it.
export const cfg = () => ({
  sonarrUrl: settings.sonarrEnabled ? settings.sonarrUrl : "", sonarrKey: settings.sonarrKey,
  radarrUrl: settings.radarrEnabled ? settings.radarrUrl : "", radarrKey: settings.radarrKey,
  qbitUrl: settings.qbitEnabled ? settings.qbitUrl : "", qbitUser: settings.qbitUser, qbitPass: settings.qbitPass,
  jellyfinUrl: settings.jellyfinEnabled ? settings.jellyfinUrl : "", jellyfinKey: settings.jellyfinKey,
});

// The Android notification watcher runs natively and keeps its own copy of these settings.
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
export const svcOf = (kind) => (kind === "movies" ? "radarr" : "sonarr");
export const cache = {};
export async function cached(key, fn) { if (!cache[key]) cache[key] = fn().catch((e) => { delete cache[key]; throw e; }); return cache[key]; }

export let currentView = "library";
export const setCurrentView = (v) => { currentView = v; };
export const kinds = () => [has.sonarr() && "shows", has.radarr() && "movies"].filter(Boolean);
export function visibleViews() {
  const v = [];
  if (kinds().length) v.push("library", "discover", "activity");
  if (has.qbit()) v.push("downloads");
  if (has.qbit() || has.jellyfin()) v.push("upload");
  return v;
}
