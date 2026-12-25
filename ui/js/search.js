import { $ } from "./core.js";
import { pushOverlay, back, stack } from "./overlays.js";
import { currentView } from "./nav.js";
import { renderLibrary } from "./library.js";
import { renderDownloads, redrawDownloads } from "./downloads.js";
import { searchDiscover, discKind } from "./discover.js";

const queries = { library: "", downloads: "", discover: "" };
export const searchText = (view) => (queries[view] || "").trim().toLowerCase();
export const SEARCH_VIEWS = Object.keys(queries);
let entry = null;

const placeholder = (view) => view === "library" ? "Search your library" : view === "downloads" ? "Search downloads"
  : discKind === "shows" ? "Search a new show" : "Search a new movie";

function rerender(view) {
  if (view === "library") renderLibrary();
  if (view === "downloads") { redrawDownloads(); renderDownloads(); }
}

export function openSearch() {
  if (entry) return;
  const view = currentView, field = $("#search-field");
  field.value = queries[view];
  field.placeholder = placeholder(view);
  $("#searchbar").hidden = false;
  setTimeout(() => field.focus(), 50);
  entry = {
    close() {
      $("#searchbar").hidden = true;
      field.blur();
      entry = null;
      if (view !== "discover" && queries[view]) { queries[view] = ""; rerender(view); }
    },
  };
  pushOverlay(entry);
}
export function closeSearch() {
  if (entry && stack[stack.length - 1] === entry) back();
}

$("#btn-search").onclick = openSearch;
$("#search-back").onclick = closeSearch;
$("#search-field").addEventListener("input", (e) => {
  queries[currentView] = e.target.value;
  rerender(currentView);
});
$("#search-field").addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  e.target.blur();
  if (currentView === "discover") searchDiscover(e.target.value.trim());
});
