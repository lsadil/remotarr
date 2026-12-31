import { load, save, snack } from "./core.js";

const KEY = "remotarr-dismissed";
// A failing tracker drops out of the warnings between retries, up to a day apart.
const FORGET_AFTER = 3 * 86400000;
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
  snack("Warning dismissed", false, { label: "Undo", run: () => { restore(added); onUndo(); } });
}
/** Forgets warnings that ended, so they show if they come back. `current`: the keys of every warning there is now. */
export function forgetEnded(current) {
  const before = JSON.stringify(dismissed), now = Date.now();
  for (const [k, goneSince] of Object.entries(dismissed)) {
    if (goneSince && now - goneSince > FORGET_AFTER) delete dismissed[k];
    else dismissed[k] = current.includes(k) ? null : goneSince || now;
  }
  if (JSON.stringify(dismissed) !== before) save(KEY, dismissed);
}
