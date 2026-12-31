import { $, $$ } from "./core.js";
import { dlLine } from "./qbit.js";
import { has, call, currentView } from "./state.js";

export const qb = { rid: 0, t: {}, server: {}, err: null };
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
export const livePct = (dl) => qb.t[dl.hash]?.progress ?? dl.p;
function updateLive() {
  $$("[data-hash]").forEach((el) => {
    const t = qb.t[el.dataset.hash]; if (!t) return;
    const pct = Math.round(t.progress * 100);
    el.textContent = el.hasAttribute("data-short") ? `${pct}%` : t.progress >= 1 ? "Importing…" : `Downloading ${pct}%`;
  });
  $$("[data-live]").forEach((el) => {
    const t = qb.t[el.dataset.live]; if (!t) return;
    $("[data-l]", el).textContent = t.progress >= 1 ? "Waiting to import" : dlLine(t);
    $("[data-p]", el).value = t.progress;
  });
}
const syncListeners = [];
export const onSync = (fn) => syncListeners.push(fn);
let ticking = false;
export async function tick() {
  if (ticking || document.hidden || !has.qbit()) return;
  if (currentView !== "downloads" && !$("[data-hash], [data-live]")) return;
  ticking = true;
  await qbSync();
  ticking = false;
  updateLive();
  syncListeners.forEach((fn) => fn());
}
setInterval(tick, 1000);
document.addEventListener("visibilitychange", tick);
