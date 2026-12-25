import { $, $$, esc, size, snack, fail, segmented, setSeg } from "./core.js";
import { parseTorrent, parseMagnet } from "./torrent.js";
import { settings, has, call, arr, cached } from "./state.js";
import { showView, onServices } from "./nav.js";
import { pushOverlay, back, stack } from "./overlays.js";

export let uploadDest = "tv";
export let fileBytes = null;
let current = null;
export const destHints = {
  tv: "Sonarr imports it into your Shows library (the show must already be in Sonarr).",
  movies: "Radarr imports it into your Movies library (the movie must already be in Radarr).",
  direct: "Downloads straight into a Jellyfin folder, no Sonarr/Radarr. Scan Jellyfin when it's done.",
};
export function updateDest() {
  $("#dest-hint").textContent = destHints[uploadDest];
  $("#direct-opts").hidden = uploadDest !== "direct";
  const shows = $("#direct-lib").value === "Shows", picker = shows && !!$("#direct-show").querySelector("mdui-menu-item");
  $("#direct-show").hidden = !picker;
  $("#direct-name").hidden = !shows || (picker && $("#direct-show").value !== OTHER);
  detectHint();
}
segmented($('[data-seg="dest"]'), (v) => { uploadDest = v; updateDest(); });
function uploadUseServices() {
  const dests = [has.sonarr() && "tv", has.radarr() && "movies", "direct"].filter(Boolean);
  $$('[data-seg="dest"] mdui-segmented-button').forEach((b) => (b.hidden = !dests.includes(b.value)));
  if (!dests.includes(uploadDest)) { uploadDest = "direct"; setSeg($('[data-seg="dest"]'), uploadDest); updateDest(); }
}
$("#direct-lib").addEventListener("change", updateDest);
onServices(uploadUseServices);

let addEntry = null;
export function openAddTorrent() {
  if (addEntry) return;
  $("#add-page").classList.add("in");
  addEntry = { page: true, close() { $("#add-page").classList.remove("in"); addEntry = null; } };
  pushOverlay(addEntry);
}
const closeAddTorrent = () => (addEntry && stack[stack.length - 1] === addEntry ? back() : Promise.resolve());
$("#add-fab").onclick = openAddTorrent;
$("#add-back").onclick = closeAddTorrent;
$("#add-page mdui-top-app-bar").scrollTarget = $("#add-page");
$("#direct-show").addEventListener("change", updateDest);

const OTHER = "__other";
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const SHOW_RE = /\bS\d{1,2}(E\d{1,3})?\b|\b\d{1,2}x\d{2}\b|\b(season|saison|temporada|staffel)\b/i;
const YEAR_RE = /\b(19|20)\d{2}\b/;
const detectKind = (name) => (SHOW_RE.test(name.replace(/[._]/g, " ")) ? "show" : YEAR_RE.test(name.replace(/[._]/g, " ")) ? "movie" : null);
const folderOf = (path) => String(path || "").split(/[\\/]/).filter(Boolean).pop();
let detected = null;

async function libraryList(svc) {
  if (!has[svc]()) return [];
  try { return await cached(`upload-${svc}`, () => arr(svc, "get", svc === "sonarr" ? "/api/v3/series" : "/api/v3/movie")); } catch { return []; }
}
function findMatch(list, name, kind) {
  const guess = norm(guessShow(name)), year = YEAR_RE.exec(name.replace(/[._]/g, " "))?.[0];
  const titles = (x) => [x.title, ...(x.alternateTitles || []).map((a) => a.title)].map(norm);
  const exact = list.filter((x) => titles(x).includes(guess));
  return (kind === "movie" && year ? exact.find((x) => String(x.year) === year) : null) || exact[0] || null;
}
async function fillShowPicker(match) {
  const series = (await libraryList("sonarr")).map((s) => ({ title: s.title, folder: folderOf(s.path) }))
    .filter((s) => s.folder).sort((a, b) => a.title.localeCompare(b.title));
  const sel = $("#direct-show");
  sel.innerHTML = series.length ? series.map((s) => `<mdui-menu-item value="${esc(s.folder)}">${esc(s.title)}</mdui-menu-item>`).join("") + `<mdui-menu-item value="${OTHER}">Other folder…</mdui-menu-item>` : "";
  if (series.length) sel.value = (match && folderOf(match.path)) || OTHER;
  updateDest();
}
function detectHint() {
  const el = $("#detect-hint");
  if (!detected) { el.hidden = true; return; }
  const { kind, match } = detected;
  const svc = kind === "show" ? "Sonarr" : "Radarr";
  const viaArr = (uploadDest === "tv" && kind === "show") || (uploadDest === "movies" && kind === "movie");
  let msg = kind === "show" ? "Looks like a show" : "Looks like a movie";
  if (viaArr) msg += match ? `: ${esc(match.title)} is in ${svc}, it will be imported.` : `, but it isn't in ${svc}: add it in Discover first, or use Direct.`;
  else msg += ".";
  el.innerHTML = msg;
  el.hidden = false;
  el.classList.toggle("error-text", viaArr && !match);
}
async function autoDetect(name) {
  const kind = detectKind(name);
  if (!kind) { detected = null; return fillShowPicker(null); }
  const match = findMatch(await libraryList(kind === "show" ? "sonarr" : "radarr"), name, kind);
  detected = { kind, match };
  const dest = kind === "show" ? (has.sonarr() ? "tv" : "direct") : (has.radarr() ? "movies" : "direct");
  uploadDest = dest;
  setSeg($('[data-seg="dest"]'), dest);
  if (dest === "direct") $("#direct-lib").value = kind === "show" ? "Shows" : "Movies";
  await fillShowPicker(kind === "show" ? match : null);
}

// guess a show folder name from a torrent name: "L.amour.est.dans.le.pre.2005.S21E19..." -> "L amour est dans le pre"
export const guessShow = (n) => n.replace(/\.torrent$/i, "").split(/[ ._](S\d{1,2}(E\d{1,3})?|(19|20)\d{2}|E\d{2}|\d{1,2}x\d{2}|season|saison|temporada|staffel|\d{3,4}p)\b/i)[0].replace(/[._]/g, " ").trim();

function clearFile() {
  fileBytes = null; $("#file").value = "";
  $("#drop-label").textContent = "Choose a .torrent file"; $("#drop").classList.remove("has");
}
export async function setTorrentFile(name, bytes) {
  $("#magnet").value = "";
  try { current = await parseTorrent(bytes); }
  catch { clearFile(); current = null; renderPreview(); return snack("This file is not a valid .torrent", true); }
  fileBytes = Array.from(bytes);
  $("#drop-label").textContent = name; $("#drop").classList.add("has");
  torrentChanged(name);
}
export function setMagnet(link) {
  if ($("#magnet").value !== link) $("#magnet").value = link;
  clearFile();
  current = parseMagnet(link.trim());
  torrentChanged(current?.name || "");
}
function torrentChanged(name) {
  renderPreview();
  if (name && !$("#direct-name").value) $("#direct-name").value = guessShow(name);
  if (name) autoDetect(name);
  else { detected = null; detectHint(); }
}
async function renderPreview() {
  const el = $("#tor-preview");
  if (!current) { el.innerHTML = ""; return; }
  const { files, hash } = current;
  el.innerHTML = `<div class="preview"><div class="title-s" style="word-break:break-word">${esc(current.name || "Unnamed torrent")}</div>
    <div class="meta">${current.size ? `<span class="tag">${size(current.size)}</span>` : ""}
      ${files.length ? `<span class="tag">${files.length} file${files.length > 1 ? "s" : ""}</span>` : `<span class="body-s">Files are known once qBittorrent has the metadata</span>`}
      <span data-dupe></span></div>
    ${files.length > 1 ? `<div class="files">${files.slice(0, 5).map((f) => `${esc(f.path)} · ${size(f.size)}`).join("<br>")}${files.length > 5 ? `<br>…and ${files.length - 5} more` : ""}</div>` : ""}</div>`;
  if (!hash || !has.qbit()) return;
  try {
    const found = await call("qbit", { method: "get", path: "/api/v2/torrents/info", params: [["hashes", hash]] });
    const slot = $("[data-dupe]", el);
    if (current?.hash === hash && found.length && slot) slot.outerHTML = `<span class="tag warn">Already in qBittorrent</span>`;
  } catch {}
}

export function openShared(json) {
  if (!json) return;
  const s = JSON.parse(json);
  if (!has.qbit()) return snack("Set up qBittorrent in Settings to add torrents", true);
  showView("downloads");
  openAddTorrent();
  if (s.magnet) setMagnet(s.magnet);
  else if (s.data) setTorrentFile(s.name, Uint8Array.from(atob(s.data), (c) => c.charCodeAt(0)));
}

$("#file").addEventListener("change", async (e) => {
  const f = e.target.files[0]; if (!f) return;
  setTorrentFile(f.name, new Uint8Array(await f.arrayBuffer()));
});
$("#magnet").addEventListener("input", () => setMagnet($("#magnet").value));

$("#btn-upload").addEventListener("click", async () => {
  const magnet = $("#magnet").value.trim();
  if (!fileBytes && !magnet) return snack("Choose a .torrent file or paste a magnet link", true);
  let category = null, savepath = null;
  if (uploadDest === "direct") {
    const lib = $("#direct-lib").value;
    const root = settings.mediaPath.replace(/\/$/, "");
    if (lib === "Shows") {
      const picked = !$("#direct-show").hidden && $("#direct-show").value !== OTHER ? $("#direct-show").value : $("#direct-name").value;
      const name = picked.trim().replace(/[\\/:*?"<>|]/g, "");
      if (!name) return snack("Enter the show folder name", true);
      savepath = `${root}/Shows/${name}`;
    } else savepath = `${root}/Movies`;
  } else category = uploadDest;
  const btn = $("#btn-upload"); btn.disabled = true;
  try {
    await call("qbit_add", { torrent: fileBytes, magnet: fileBytes ? null : magnet, category, savepath });
    snack("Added to qBittorrent");
    clearFile(); current = null; detected = null; renderPreview(); detectHint(); $("#magnet").value = ""; $("#direct-name").value = "";
    await closeAddTorrent();
    showView("downloads");
  } catch (err) { fail(err); }
  btn.disabled = false;
});
