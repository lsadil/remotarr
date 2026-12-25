import { $, $$, snack, fail, segmented, setSeg } from "./core.js";
import { settings, has, call, arr } from "./state.js";
import { showView } from "./nav.js";

// ================================================================== UPLOAD
export let uploadDest = "tv";
export let fileBytes = null;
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
/** Torrent upload needs qBittorrent, the scan card Jellyfin, the Show/Movie destinations their *arr. */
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

$("#file").addEventListener("change", async (e) => {
  const f = e.target.files[0]; if (!f) return;
  fileBytes = Array.from(new Uint8Array(await f.arrayBuffer()));
  $("#drop-label").textContent = f.name;
  $("#drop").classList.add("has");
  if (!$("#direct-name").value) $("#direct-name").value = guessShow(f.name);
});
$("#magnet").addEventListener("input", () => {
  const m = $("#magnet").value; const dn = /[?&]dn=([^&]+)/.exec(m);
  if (dn && !$("#direct-name").value) $("#direct-name").value = guessShow(decodeURIComponent(dn[1].replace(/\+/g, " ")));
});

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
    fileBytes = null; $("#file").value = ""; $("#magnet").value = ""; $("#direct-name").value = "";
    $("#drop-label").textContent = "Choose a .torrent file"; $("#drop").classList.remove("has");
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
