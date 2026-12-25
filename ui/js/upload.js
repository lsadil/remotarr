import { $, $$, esc, size, snack, fail, segmented, setSeg } from "./core.js";
import { parseTorrent, parseMagnet } from "./torrent.js";
import { settings, has, call, arr } from "./state.js";
import { showView } from "./nav.js";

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
  $("#direct-name-wrap").hidden = $("#direct-lib").value !== "Shows";
}
segmented($('[data-seg="dest"]'), (v) => { uploadDest = v; updateDest(); });
export function uploadUseServices() {
  $("#upload-torrent").hidden = !has.qbit();
  $("#upload-jellyfin").hidden = !has.jellyfin();
  const dests = [has.sonarr() && "tv", has.radarr() && "movies", "direct"].filter(Boolean);
  $$('[data-seg="dest"] button').forEach((b) => (b.hidden = !dests.includes(b.dataset.v)));
  if (!dests.includes(uploadDest)) { uploadDest = "direct"; setSeg($('[data-seg="dest"]'), uploadDest); updateDest(); }
}
$("#direct-lib").addEventListener("change", updateDest);

// guess a show folder name from a torrent name: "L.amour.est.dans.le.pre.2005.S21E19..." -> "L amour est dans le pre"
export const guessShow = (n) => n.replace(/\.torrent$/i, "").split(/[ .](S\d{1,2}|(19|20)\d{2}|E\d{2})/i)[0].replace(/[._]/g, " ").trim();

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
      const name = $("#direct-name").value.trim().replace(/[\\/:*?"<>|]/g, "");
      if (!name) return snack("Enter the show folder name", true);
      savepath = `${root}/Shows/${name}`;
    } else savepath = `${root}/Movies`;
  } else category = uploadDest;
  const btn = $("#btn-upload"); btn.disabled = true;
  try {
    await call("qbit_add", { torrent: fileBytes, magnet: fileBytes ? null : magnet, category, savepath });
    snack("Added to qBittorrent");
    clearFile(); current = null; renderPreview(); $("#magnet").value = ""; $("#direct-name").value = "";
    showView("downloads");
  } catch (err) { fail(err); }
  btn.disabled = false;
});

$("#btn-scan").addEventListener("click", async () => {
  const b = $("#btn-scan"); b.disabled = true;
  try { await call("jellyfin_scan"); $("#scan-status").textContent = `Scan started at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`; snack("Jellyfin is scanning"); }
  catch (err) { fail(err); }
  b.disabled = false;
});
