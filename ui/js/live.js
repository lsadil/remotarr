import { $, $$ } from "./core.js";
import { has, call } from "./state.js";
import { currentView } from "./nav.js";
import { renderDownloads } from "./downloads.js";

// ================================================================== LIVE qBITTORRENT
// One incremental feed (/sync/maindata) polled every second while something on
// screen needs it: only changes come back, so it stays light.
export const qb = { rid: 0, t: {}, server: {}, err: null };
export async function qbSync() {
  try {
    const d = await call("qbit", { method: "get", path: "/api/v2/sync/maindata", params: [["rid", String(qb.rid)]] });
    if (d.full_update) qb.t = {};
    for (const [h, part] of Object.entries(d.torrents || {})) qb.t[h] = { ...(qb.t[h] || {}), ...part, hash: h };
    for (const h of d.torrents_removed || []) delete qb.t[h];
    Object.assign(qb.server, d.server_state || {});
    qb.rid = d.rid ?? 0; qb.err = null;
  } catch (e) { qb.err = String(e); qb.rid = 0; }
}
export const livePct = (dl) => qb.t[dl.hash]?.progress ?? dl.p;
export function updateLive() {
  $$("[data-hash]").forEach((el) => {
    const t = qb.t[el.dataset.hash]; if (!t) return;
    const pct = Math.round(t.progress * 100);
    el.textContent = el.hasAttribute("data-short") ? `${pct}%` : t.progress >= 1 ? "Importing…" : `Downloading ${pct}%`;
  });
}
export let ticking = false;
export async function tick() {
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
