import { $, $$, icon, pullToRefresh } from "./core.js";
import { has, cache } from "./state.js";
import { loadLibrary, libraryUseKinds } from "./library.js";
import { loadTrackerChips, discoverUseKinds } from "./discover.js";
import { uploadUseServices } from "./upload.js";
import { tick } from "./live.js";
import { loadActivity } from "./activity.js";
import { redrawDownloads, exitSelect } from "./downloads.js";
import { openSettings } from "./settings-page.js";

export const titles = { library: "Library", discover: "Discover", activity: "Activity", downloads: "Downloads", upload: "Upload" };
export let currentView = "library";
export const kinds = () => [has.sonarr() && "shows", has.radarr() && "movies"].filter(Boolean);
export function visibleViews() {
  const v = [];
  if (kinds().length) v.push("library", "discover", "activity");
  if (has.qbit()) v.push("downloads");
  if (has.qbit() || has.jellyfin()) v.push("upload");
  return v;
}
export function applyServices() {
  const views = visibleViews();
  $$("#navbar button").forEach((b) => (b.hidden = !views.includes(b.dataset.view)));
  const k = kinds();
  for (const el of [$('[data-seg="lib"]'), $('[data-seg="disc"]')]) {
    $$("button", el).forEach((b) => (b.hidden = !k.includes(b.dataset.v)));
    el.hidden = k.length < 2;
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
  if (v === "activity") loadActivity();
  if (v === "downloads") { redrawDownloads(); tick(); }
}
$("#navbar").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) showView(b.dataset.view); });
window.addEventListener("scroll", () => $("#appbar").classList.toggle("scrolled", window.scrollY > 4));
$("#btn-refresh").innerHTML = icon("refresh");
$("#btn-settings").innerHTML = icon("settings");
$("#btn-select").innerHTML = icon("checklist");
const refreshView = () => { for (const k in cache) delete cache[k]; showView(currentView); };
$("#btn-refresh").onclick = refreshView;
pullToRefresh($("main"), () => window.scrollY, refreshView);
$("#btn-settings").onclick = () => openSettings();
