import { $, $$, pullToRefresh } from "./core.js";
import { has, cache } from "./state.js";
import { loadLibrary, libraryUseKinds, openLibrarySheet, libFiltered } from "./library.js";
import { loadTrackerChips, discoverUseKinds, discoverPrompt } from "./discover.js";
import { closeSearch, SEARCH_VIEWS } from "./search.js";
import { uploadUseServices } from "./upload.js";
import { tick } from "./live.js";
import { loadActivity } from "./activity.js";
import { redrawDownloads, exitSelect, openDownloadsSheet, dlFiltered } from "./downloads.js";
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
  $$("#navbar mdui-navigation-bar-item").forEach((b) => (b.hidden = !views.includes(b.value)));
  const k = kinds();
  for (const el of [$('[data-seg="lib"]'), $('[data-seg="disc"]')]) {
    $$("mdui-segmented-button", el).forEach((b) => (b.hidden = !k.includes(b.value)));
    el.hidden = k.length < 2;
  }
  if (k.length) { libraryUseKinds(k); discoverUseKinds(k); }
  uploadUseServices();
}

export function showView(v) {
  const views = visibleViews();
  if (!views.includes(v)) v = views[0] || "library";
  if (v !== "downloads") exitSelect();
  closeSearch();
  currentView = v;
  $("#btn-select").hidden = v !== "downloads";
  $("#btn-search").hidden = !SEARCH_VIEWS.includes(v);
  $("#btn-filter").hidden = v !== "library" && v !== "downloads";
  $("#btn-filter").classList.toggle("on", v === "library" ? libFiltered() : v === "downloads" && dlFiltered());
  $("#navbar").value = v;
  $$(".view").forEach((s) => s.classList.toggle("active", s.id === "view-" + v));
  $("#appbar-title").textContent = titles[v];
  window.scrollTo(0, 0);
  if (v === "library") loadLibrary();
  if (v === "discover") { loadTrackerChips(); discoverPrompt(); }
  if (v === "activity") loadActivity();
  if (v === "downloads") { redrawDownloads(); tick(); }
}
$("#navbar").addEventListener("change", (e) => { if (e.target.value && e.target.value !== currentView) showView(e.target.value); });
const refreshView = () => { for (const k in cache) delete cache[k]; showView(currentView); };
$("#btn-refresh").onclick = refreshView;
$("#btn-filter").onclick = () => (currentView === "downloads" ? openDownloadsSheet() : openLibrarySheet());
pullToRefresh($("main"), () => window.scrollY, refreshView);
$("#btn-settings").onclick = () => openSettings();
