import { esc, size, snack } from "./core.js";
import { arr } from "./state.js";
import { back, openSheet } from "./overlays.js";

const appName = (service) => (service === "sonarr" ? "Sonarr" : "Radarr");
const hashOf = (x) => (x.downloadId || "").toLowerCase();
const text = (e) => String(e).replace(/^Error: /, "");

const isGrabOf = (x, guid) => x.eventType === "grabbed" && x.downloadId && (x.data?.guid ?? x.data?.Guid) === guid;
const newest = (list) => list.sort((a, b) => new Date(b.date) - new Date(a.date))[0];
const historyOf = (service, mediaId) => (service === "sonarr"
  ? arr(service, "get", "/api/v3/history/series", { query: { seriesId: mediaId } })
  : arr(service, "get", "/api/v3/history/movie", { query: { movieId: mediaId } }));

// Sonarr/Radarr list a new download only several seconds after the grab
const SENT_FOR = 120000;
let sent = [];

/** Releases sent from this app that the queue doesn't list yet: [{mediaId, episodeIds, title, hash}]. */
export async function sentDownloads(service, records) {
  sent = sent.filter((s) => Date.now() - s.at < SENT_FOR);
  const listed = new Set(records.map(hashOf));
  const waiting = [];
  await Promise.all(sent.filter((s) => s.service === service).map(async (s) => {
    const history = await historyOf(service, s.mediaId).catch(() => []);
    const grab = newest(history.filter((x) => isGrabOf(x, s.guid)));
    if (grab) s.hash = hashOf(grab);
    const over = grab && history.some((x) => hashOf(x) === s.hash && new Date(x.date) > new Date(grab.date));
    if (over || (s.hash && listed.has(s.hash))) sent = sent.filter((x) => x !== s);
    else waiting.push(s);
  }));
  return waiting;
}

export async function sendPick(service, picked, r) {
  const s = { service, mediaId: picked.mediaId, episodeIds: picked.episodeIds, guid: r.guid, title: r.title, hash: "", at: Date.now() };
  sent.push(s);
  try { await arr(service, "post", "/api/v3/release", { body: { guid: r.guid, indexerId: r.indexerId } }); }
  catch (e) { sent = sent.filter((x) => x !== s); throw e; }
}

async function coveredEpisodes(query, r) {
  const one = query.episodeId ? await arr("sonarr", "get", `/api/v3/episode/${query.episodeId}`) : null;
  const seriesId = query.seriesId ?? one.seriesId;
  const seasonNumber = r.mappedSeasonNumber ?? query.seasonNumber ?? one?.seasonNumber;
  const eps = await arr("sonarr", "get", "/api/v3/episode", { query: { seriesId, seasonNumber, includeEpisodeFile: true } });
  const numbers = r.mappedEpisodeNumbers?.length ? r.mappedEpisodeNumbers : r.episodeNumbers || [];
  const covered = r.fullSeason ? eps : numbers.length ? eps.filter((e) => numbers.includes(e.episodeNumber)) : eps.filter((e) => e.id === query.episodeId);
  return { seriesId, covered };
}

// Downloads in progress and files on disk for what release r contains
export async function findPicked(service, query, r) {
  const queue = arr(service, "get", "/api/v3/queue", { query: { pageSize: 1000 } });
  let mediaId, records, mine, files, ids = null;
  if (service === "sonarr") {
    const [{ seriesId, covered }, q] = await Promise.all([coveredEpisodes(query, r), queue]);
    mediaId = seriesId;
    records = q.records || [];
    ids = new Set(covered.map((e) => e.id));
    mine = records.filter((x) => x.seriesId === seriesId);
    files = [...new Map(covered.filter((e) => e.hasFile && e.episodeFile).map((e) => [e.episodeFile.id, e.episodeFile])).values()];
  } else {
    const [m, q] = await Promise.all([arr("radarr", "get", `/api/v3/movie/${query.movieId}`), queue]);
    mediaId = query.movieId;
    records = q.records || [];
    mine = records.filter((x) => x.movieId === mediaId);
    files = m.hasFile && m.movieFile ? [m.movieFile] : [];
  }
  // a season pack has one queue record per episode, all with the same downloadId
  const byDownload = new Map();
  for (const x of mine) {
    if (/^import(ing|ed)$/i.test(x.trackedDownloadState || "")) continue;
    const key = hashOf(x) || `id${x.id}`;
    const d = byDownload.get(key) || { id: x.id, hash: hashOf(x), title: x.title, size: x.size, left: x.sizeleft, hit: false, others: 0 };
    if (!ids || ids.has(x.episodeId)) d.hit = true; else d.others++;
    byDownload.set(key, d);
  }
  for (const s of (await sentDownloads(service, records)).filter((x) => x.mediaId === mediaId))
    byDownload.set(s, { sent: s, hash: s.hash, title: s.title, hit: !ids || s.episodeIds.some((id) => ids.has(id)), others: ids ? s.episodeIds.filter((id) => !ids.has(id)).length : 0 });
  return { mediaId, episodeIds: ids ? [...ids] : [], files, downloads: [...byDownload.values()].filter((d) => d.hit) };
}

// Resolves to "replace", "add" or null (cancelled)
export function askReplace(service, { downloads, files }, r) {
  const app = appName(service), active = downloads.length > 0;
  const list = active
    ? downloads.map((d) => [d.title, d.size ? `Downloading · ${Math.round((1 - d.left / d.size) * 100)}%` : "Waiting"])
    : files.map((f) => [f.relativePath, `On disk · ${f.quality?.quality?.name || "?"} · ${size(f.size)}`]);
  const others = downloads.reduce((n, d) => n + d.others, 0);
  const s = list.length > 1 ? "s" : "";
  const item = ([title, sub]) => `<div class="title-s" style="word-break:break-word">${esc(title)}</div><div class="body-s">${esc(sub)}</div>`;
  const button = (mode, variant, label) => `<mdui-button full-width variant="${variant}" data-m="${mode}" style="margin-top:8px">${label}</mdui-button>`;
  return new Promise((resolve) => {
    let result = null;
    const sheet = openSheet(`
      <div class="title-l">${active ? "Already downloading" : "Already in your library"}</div>
      <div class="preview">${list.slice(0, 3).map(item).join("")}${list.length > 3 ? `<div class="body-s">and ${list.length - 3} more</div>` : ""}</div>
      <div class="section-title">New pick</div>
      <div class="preview">${item([r.title, `${r.quality?.quality?.name || "?"} · ${size(r.size)}`])}</div>
      ${active ? `<p class="body-s">Replacing deletes the first download${s} and ${s ? "their" : "its"} data. If you download both, ${app} still keeps only one file: the last to finish replaces the other.</p>
        ${others ? `<p class="reasons">Replacing also stops ${others} other episode${others > 1 ? "s" : ""} in the first download${s}.</p>` : ""}
        ${button("replace", "filled", `Replace the first download${s}`)}${button("add", "tonal", "Download both")}`
      : `<p class="body-s">${app} replaces the current file${s} when the new release finishes downloading.</p>
        ${button("replace", "filled", "Download and replace")}`}
      ${button("", "text", "Cancel")}`, (el) => {
      el.onclick = (e) => {
        const b = e.target.closest("[data-m]"); if (!b || result) return;
        if (b.dataset.m) result = b.dataset.m;
        back();
      };
    });
    const close = sheet.close;
    sheet.close = () => { close(); resolve(result); };
  });
}

// The new torrent's hash, so that picking the same torrent again never deletes it
async function grabbedHash(service, mediaId, guid) {
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((r) => setTimeout(r, 1000));
    const grab = newest((await historyOf(service, mediaId)).filter((x) => isGrabOf(x, guid)));
    if (grab) return hashOf(grab);
  }
  throw new Error("the new one isn't confirmed yet. Remove the first from Activity");
}

// Waits until the queue lists a release sent moments ago: only then can it be removed
async function listedDownload(service, s) {
  snack("Removing the first download…");
  await arr(service, "post", "/api/v3/command", { body: { name: "RefreshMonitoredDownloads" } }).catch(() => {});
  for (let i = 0; i < 12; i++) {
    if (i) await new Promise((r) => setTimeout(r, 1500));
    const records = (await arr(service, "get", "/api/v3/queue", { query: { pageSize: 1000 } })).records || [];
    await sentDownloads(service, records);
    const x = s.hash && records.find((q) => hashOf(q) === s.hash);
    if (x) return { id: x.id, hash: s.hash };
  }
  throw new Error(`${appName(service)} doesn't list it. Check Activity`);
}

// Call once the new release was sent. Returns the message to show.
export async function removePicked(service, picked, r) {
  if (!picked.downloads.length) return `Sent to qBittorrent. ${appName(service)} replaces the current file once it's downloaded.`;
  try {
    const hash = await grabbedHash(service, picked.mediaId, r.guid);
    let removed = 0;
    for (const d of picked.downloads) {
      const x = d.sent && d.sent.guid !== r.guid ? await listedDownload(service, d.sent) : d;
      if (x.hash === hash || d.sent?.guid === r.guid) continue;
      await arr(service, "delete", `/api/v3/queue/${x.id}`, { query: { removeFromClient: true, blocklist: false, skipRedownload: true } });
      removed++;
    }
    if (!removed) return "That release was already downloading";
  } catch (e) { throw new Error(`New release sent, but the first download was kept: ${text(e)}`); }
  return "Replaced. The new release is downloading.";
}
