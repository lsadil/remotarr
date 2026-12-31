import { $ } from "./core.js";
import { pushOverlay, back, stack } from "./overlays.js";
import { currentView } from "./state.js";
import { onLeaveView } from "./nav.js";

const queries = {};
const handlers = {};
export const onSearch = (view, h) => { handlers[view] = h; queries[view] = ""; };
export const searchText = (view) => (queries[view] || "").trim().toLowerCase();
let entry = null, leaving = false;

export function openSearch() {
  if (entry) return;
  const view = currentView, h = handlers[view], field = $("#search-field");
  field.value = queries[view];
  field.placeholder = h.placeholder();
  $("#search-clear").hidden = !field.value;
  $("#searchbar").hidden = false;
  setTimeout(() => field.focus(), 50);
  entry = {
    close() {
      $("#searchbar").hidden = true;
      field.blur();
      entry = null;
      if (h.cleared && !leaving) { queries[view] = ""; h.cleared(); }
      leaving = false;
      if (h.input && queries[view]) { queries[view] = ""; h.input(); }
    },
  };
  pushOverlay(entry);
}
function closeSearch() {
  if (entry && stack[stack.length - 1] === entry) back();
}
onLeaveView(() => { leaving = !!entry; closeSearch(); });

$("#btn-search").onclick = openSearch;
$("#search-back").onclick = closeSearch;
$("#search-clear").onclick = () => {
  const field = $("#search-field");
  field.value = "";
  field.dispatchEvent(new Event("input"));
  field.focus();
};
$("#search-field").addEventListener("input", (e) => {
  queries[currentView] = e.target.value;
  $("#search-clear").hidden = !e.target.value;
  handlers[currentView]?.input?.();
  if (!e.target.value) handlers[currentView]?.cleared?.();
});
$("#search-field").addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  e.target.blur();
  handlers[currentView]?.submit?.(e.target.value.trim());
});
