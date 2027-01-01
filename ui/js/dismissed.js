import { load, save, snack } from "./core.js";

const KEY = "remotarr-dismissed";
let dismissed = load(KEY, {});
const hooks = [];
export const onDismissChange = (fn) => hooks.push(fn);
const changed = () => { save(KEY, dismissed); hooks.forEach((fn) => fn()); };

export const trackerKey = (indexer) => `tracker|${indexer}`;
export const isDismissed = (keys) => keys.length > 0 && keys.every((k) => k in dismissed);
export function restore(keys) {
  keys.forEach((k) => delete dismissed[k]);
  changed();
}
export function dismiss(keys, onUndo) {
  const added = keys.filter((k) => !(k in dismissed));
  added.forEach((k) => (dismissed[k] = null));
  changed();
  snack("Warning dismissed for good", false, { label: "Undo", run: () => { restore(added); onUndo(); } });
}
/** The part of each warning that is (or isn't) dismissed: one can name several trackers, each dismissed on its own. */
export const pickIssues = (issues, wanted) => issues.flatMap((x) => {
  const keys = x.keys.filter((k) => k in dismissed === wanted);
  if (keys.length === x.keys.length) return x.keys.length || !wanted ? [x] : [];
  return keys.length ? [{ ...x, keys, message: x.message.replace(/: .+$/, () => `: ${keys.map((k) => k.slice(trackerKey("").length)).join(", ")}`) }] : [];
});
