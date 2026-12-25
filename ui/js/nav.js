import { $, $$, icon } from "./core.js";
import { has, cache } from "./state.js";
import { loadLibrary, libraryUseKinds } from "./library.js";
import { loadTrackerChips, discoverUseKinds } from "./discover.js";
import { uploadUseServices } from "./upload.js";
import { tick } from "./live.js";
import { redrawDownloads, exitSelect } from "./downloads.js";
import { openSettings } from "./settings-page.js";

// ------------------------------------------------------------------ navigation
export const titles = { library: "Library", discover: "Discover", downloads: "Downloads", upload: "Upload" };
export let currentView = "library";
// ------------------------------------------------------------------ enabled services
/** Library kinds whose service is on. */
export const kinds = () => [has.sonarr() && "shows", has.radarr() && "movies"].filter(Boolean);
export function visibleViews() {
  const v = [];
  if (kinds().length) v.push("library", "discover");
  if (has.qbit()) v.push("downloads");
  if (has.qbit() || has.jellyfin()) v.push("upload");
  return v;
}
/** Show only what the enabled services can do: tabs, Shows/Movies switches, upload parts. */
export function applyServices() {
  const views = visibleViews();
  $$("#navbar button").forEach((b) => (b.hidden = !views.includes(b.dataset.view)));
  const k = kinds();
  for (const el of [$('[data-seg="lib"]'), $('[data-seg="disc"]')]) {
    $$("button", el).forEach((b) => (b.hidden = !k.includes(b.dataset.v)));
    el.hidden = k.length < 2; // a single kind needs no switch
  }
  if (k.length) { libraryUseKinds(k); discoverUseKinds(k); }
  uploadUseServices();
}

export function showView(v) {
  const views = visibleViews();
  if (!views.includes(v)) v = views[0] || "library";
  if (v !== "downloads") exitSelect();
  currentView = v;
  $("#btn-select").hidden = v !== "downloads";
  $$("#navbar button").forEach((b) => b.classList.toggle("active", b.dataset.view === v));
  $$(".view").forEach((s) => s.classList.toggle("active", s.id === "view-" + v));
  $("#appbar-title").textContent = titles[v];
  window.scrollTo(0, 0);
  if (v === "library") loadLibrary();
  if (v === "discover") loadTrackerChips();
  if (v === "downloads") { redrawDownloads(); tick(); }
}
$("#navbar").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) showView(b.dataset.view); });
window.addEventListener("scroll", () => $("#appbar").classList.toggle("scrolled", window.scrollY > 4));
$("#btn-refresh").innerHTML = icon("refresh");
$("#btn-settings").innerHTML = icon("settings");
$("#btn-select").innerHTML = icon("checklist");
$("#btn-refresh").onclick = () => { for (const k in cache) delete cache[k]; showView(currentView); };
$("#btn-settings").onclick = () => openSettings();
