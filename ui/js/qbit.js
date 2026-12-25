import { size } from "./core.js";
import { call } from "./state.js";
export const isPaused = (t) => /paused|stopped/i.test(t.state);
export const isDone = (t) => t.progress >= 1;
export const fmtEta = (s) => (s > 0 && s < 8640000) ? (s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.floor(s % 3600 / 60)).padStart(2, "0")}` : `${Math.max(1, Math.round(s / 60))} min`) : "";
export const speed = (b) => `${size(b || 0)}/s`;

export const isError = (t) => /error|missingFiles/i.test(t.state);

export function dlLine(t) {
  if (isError(t)) return "Error";
  if (isPaused(t)) return isDone(t) ? "Done · paused" : `Paused · ${Math.round(t.progress * 100)}%`;
  if (isDone(t)) return `Done · ↑ ${speed(t.upspeed)}`;
  if (/stalled|meta/i.test(t.state)) return `${Math.round(t.progress * 100)}% · waiting for peers`;
  return `${Math.round(t.progress * 100)}% · ${speed(t.dlspeed)}${fmtEta(t.eta) ? " · " + fmtEta(t.eta) : ""}`;
}

// qBittorrent v5 renamed pause/resume to stop/start: try new, fall back to old.
export async function qbAction(newName, oldName, hash, extra = []) {
  const params = [["hashes", hash], ...extra];
  try { await call("qbit", { method: "post", path: `/api/v2/torrents/${newName}`, params }); }
  catch (e) { if (!oldName || !/404/.test(String(e))) throw e; await call("qbit", { method: "post", path: `/api/v2/torrents/${oldName}`, params }); }
}
