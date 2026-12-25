import { $ } from "./core.js";
import { pushOverlay, back, stack } from "./overlays.js";
import { currentView } from "./state.js";
import { onLeaveView } from "./nav.js";

const queries = {};
const handlers = {};
/** h: { placeholder(), input()? (live filtering, cleared on close), submit(term)? (on Enter, kept on close) } */
export const onSearch = (view, h) => { handlers[view] = h; queries[view] = ""; };
export const searchText = (view) => (queries[view] || "").trim().toLowerCase();
let entry = null;

export function openSearch() {
  if (entry) return;
  const view = currentView, h = handlers[view], field = $("#search-field");
  field.value = queries[view];
  field.placeholder = h.placeholder();
  $("#searchbar").hidden = false;
  setTimeout(() => field.focus(), 50);
  entry = {
    close() {
      $("#searchbar").hidden = true;
      field.blur();
      entry = null;
      if (h.input && queries[view]) { queries[view] = ""; h.input(); }
    },
  };
  pushOverlay(entry);
}
export function closeSearch() {
  if (entry && stack[stack.length - 1] === entry) back();
}
onLeaveView(closeSearch);

$("#btn-search").onclick = openSearch;
$("#search-back").onclick = closeSearch;
$("#search-field").addEventListener("input", (e) => {
  queries[currentView] = e.target.value;
  handlers[currentView]?.input?.();
});
$("#search-field").addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  e.target.blur();
  handlers[currentView]?.submit?.(e.target.value.trim());
});
