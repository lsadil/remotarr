// Which library title each torrent belongs to, from Sonarr's and Radarr's grab history
import { load, save, forget } from "./core.js";
import { arr, kinds } from "./state.js";
import { category } from "./categories.js";
import { libItem, libItems } from "./library.js";

const KEY = "remotarr-torrents", RETRY = 15000, NEW = 120;
let known = load(KEY, {});
let asked = 0;
const tried = new Set();
export const clearMatches = () => { known = {}; tried.clear(); forget(KEY); };

export function matchOf(hash) {
  const m = known[hash.toLowerCase()], item = m && libItem(m.kind, m.id);
  if (!item) return null;
  return { item, kind: m.kind, title: m.part ? `${item.title} · ${m.part}` : item.title };
}

function partOf(title) {
  const m = title.match(/\bS(\d{1,3})(E\d{1,4})?(?![a-z])/i);
  return !m ? "" : m[2] ? m[0].toUpperCase() : `Season ${+m[1]}`;
}

/** Looks up the torrents not matched yet; true if any was found. */
export async function matchTorrents(torrents) {
  const now = Date.now();
  const todo = torrents.filter((t) => !known[t.hash.toLowerCase()] && (!tried.has(t.hash) || now / 1000 - t.added_on < NEW));
  if (!todo.length || now - asked < RETRY) return false;
  asked = now;
  const wanted = new Set(todo.map((t) => t.hash.toLowerCase()));
  let found = false, complete = true;
  await Promise.all(kinds().map(async (kind) => {
    try {
      const [{ records = [] }] = await Promise.all([arr(category(kind).service, "get", "/api/v3/history",
        { query: { page: 1, pageSize: todo.length > 5 ? 500 : 50, eventType: 1, sortKey: "date", sortDirection: "descending" } }), libItems(kind)]);
      for (const r of records) {
        const hash = (r.downloadId || "").toLowerCase();
        if (!wanted.has(hash) || known[hash]) continue;
        known[hash] = { kind, id: r.seriesId ?? r.movieId, part: kind === "shows" ? partOf(r.sourceTitle || "") : "" };
        found = true;
      }
    } catch { complete = false; }
  }));
  if (complete) todo.forEach((t) => tried.add(t.hash));
  if (found) {
    const here = new Set(torrents.map((t) => t.hash.toLowerCase()));
    known = Object.fromEntries(Object.entries(known).filter(([h]) => here.has(h)));
    save(KEY, known);
  }
  return found;
}
