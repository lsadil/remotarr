import { $, $$, icon, slotIcon, esc, posterImg, snack, fail, spinner, empty, showError, load, save, renderTabs, pager } from "./core.js";
import { settings, arr, cache, cached, kinds } from "./state.js";
import { back, openSheet } from "./overlays.js";
import { registerView } from "./nav.js";
import { onSearch, openSearch } from "./search.js";
import { trackerName } from "./trackers.js";
import { category, addToArr } from "./categories.js";
let discKind = null;
let discTracker = null;
const results = {};

async function loadTrackerChips() {
  const el = $("#disc-trackers");
  try {
    const idx = await cached("indexers-" + discKind, () => arr(category(discKind).service, "get", "/api/v3/indexer"));
    const names = idx.filter((i) => i.enableInteractiveSearch !== false).map((i) => i.name);
    el.innerHTML = `<mdui-chip class="chip" variant="filter" ${discTracker === null ? "selected" : ""} data-t="">Automatic</mdui-chip>` +
      names.sort((a, b) => (b.toLowerCase().includes((settings.preferredTracker || "~").toLowerCase())) - (a.toLowerCase().includes((settings.preferredTracker || "~").toLowerCase())) || a.localeCompare(b))
        .map((n) => `<mdui-chip class="chip" variant="filter" ${discTracker === n ? "selected" : ""} data-t="${esc(n)}">${esc(trackerName(n))}</mdui-chip>`).join("");
  } catch { el.innerHTML = ""; }
}
$("#disc-trackers").addEventListener("click", (e) => {
  const c = e.target.closest(".chip"); if (!c) return;
  discTracker = c.dataset.t || null;
  $$(".chip", $("#disc-trackers")).forEach((x) => (x.selected = x === c));
  snack(discTracker ? `New additions: you'll pick a ${trackerName(discTracker)} release` : "New additions: best release, any tracker");
});
function setDiscKind(v) {
  discKind = v;
  discoverPrompt();
}
function discoverPrompt(kind = discKind) {
  const list = discTabs.page(kind);
  if (results[kind] || list.childElementCount) return;
  list.innerHTML = `<div class="empty">${icon("search")}<div>Find a ${category(kind).noun} to add</div>
    <mdui-button variant="tonal" data-a="open-search" style="margin-top:16px">${slotIcon("search")}Search</mdui-button></div>`;
}
const discTabs = pager($("#disc-tabs"), $("#disc-list"), (v) => { setDiscKind(v); loadTrackerChips(); });
function discoverUseKinds(k) {
  if (!k.includes(discKind)) setDiscKind(k[0] ?? null);
  renderTabs($("#disc-tabs"), k.map((id) => [id, category(id).label]), discKind);
  discTabs.set(discKind);
}
registerView("discover", { title: "Discover", show: () => { loadTrackerChips(); kinds().forEach((k) => discoverPrompt(k)); }, services: discoverUseKinds, search: true });
onSearch("discover", { placeholder: () => `Search a new ${category(discKind).noun}`, submit: (term) => searchDiscover(term) });

async function searchDiscover(term) {
  if (!term) return;
  const list = discTabs.page(discKind);
  list.innerHTML = spinner();
  try {
    const cat = category(discKind);
    const found = results[cat.id] = await arr(cat.service, "get", cat.lookup, { query: { term } });
    if (!found.length) { list.innerHTML = empty("search", "No results"); return; }
    list.innerHTML = `<div class="list">${found.slice(0, 30).map((r, i) => {
      const inLib = r.id > 0;
      const sub = cat.lookupLine(r);
      return `<button class="row click" data-i="${i}">${posterImg(r)}
        <div class="grow"><div class="title-m ellipsis">${esc(r.title)}</div><div class="body-s">${sub}</div>
        <div class="meta">${inLib ? `<span class="tag ok">In library</span>` : `<span class="tag accent">${icon("add").replace('class="i"', 'class="i" style="width:14px;height:14px;margin-right:2px"')}Add</span>`}</div>
        <div class="body-s" style="margin-top:6px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(r.overview || "")}</div></div>
      </button>`;
    }).join("")}</div>`;
  } catch (err) { showError(list, "search", err, () => searchDiscover(term)); }
}

$("#disc-list").addEventListener("click", (e) => {
  if (e.target.closest("[data-a=open-search]")) return openSearch();
  const r = e.target.closest(".row[data-i]"); if (!r) return;
  const kind = r.closest("[data-pane]").dataset.pane, item = results[kind][+r.dataset.i];
  if (item.id > 0) return category(kind).open(item.id);
  openAddSheet(kind, item);
});

async function openAddSheet(kind, item) {
  const cat = category(kind), service = cat.service;
  let profiles, roots;
  try {
    [profiles, roots] = await Promise.all([
      cached("qp-" + service, () => arr(service, "get", "/api/v3/qualityprofile")),
      cached("rf-" + service, () => arr(service, "get", "/api/v3/rootfolder")),
    ]);
  } catch (err) { return fail(err); }
  const prefQ = String(load("qp-" + service, ""));
  const trackerLabel = discTracker ? trackerName(discTracker) : null;
  const sheet = openSheet(`
    <div class="hero">${posterImg(item)}<div class="grow"><div class="title-l">${esc(item.title)}</div><div class="body-s">${item.year || ""}</div></div></div>
    <mdui-select id="add-q" variant="outlined" label="Quality profile" value="${esc(profiles.some((p) => String(p.id) === prefQ) ? prefQ : String(profiles[0]?.id ?? ""))}">${slotIcon("expand", "end-icon")}
      ${profiles.map((p) => `<mdui-menu-item value="${p.id}">${esc(p.name)}</mdui-menu-item>`).join("")}</mdui-select>
    <mdui-select id="add-root" variant="outlined" label="Folder" value="${esc(roots[0]?.path ?? "")}">${slotIcon("expand", "end-icon")}
      ${roots.map((r) => `<mdui-menu-item value="${esc(r.path)}">${esc(r.path)}</mdui-menu-item>`).join("")}</mdui-select>
    ${cat.addFields}
    <div class="section-title" style="margin-top:16px">Download</div>
    <mdui-radio-group id="add-mode" value="${trackerLabel ? "pick" : "auto"}">
      <mdui-radio value="auto"><div><div class="label-l">Automatic</div><div class="body-s">${cat.autoHint}</div></div></mdui-radio>
      <mdui-radio value="pick"><div><div class="label-l">Let me pick the release</div><div class="body-s">${trackerLabel ? `Filtered on ${esc(trackerLabel)}` : "Choose the tracker and file yourself"}</div></div></mdui-radio>
    </mdui-radio-group>
    <mdui-button variant="filled" full-width id="add-go" style="margin-top:16px">${slotIcon("add")}Add ${cat.noun}</mdui-button>`,
    (el) => {
      $("#add-go", el).onclick = async () => {
        const btn = $("#add-go", el); btn.disabled = true;
        const qp = +$("#add-q", el).value; save("qp-" + service, qp);
        const auto = $("#add-mode", el).value === "auto";
        const body = { ...item, qualityProfileId: qp, rootFolderPath: $("#add-root", el).value, monitored: true };
        try {
          cat.addBody(body, el, auto);
          const added = await addToArr(cat, body);
          await back();
          snack(auto ? `${item.title} added. Downloading the best release.` : `${item.title} added. Pick a release.`);
          for (const k in cache) if (k.startsWith("lib")) delete cache[k];
          cat.afterAdd(added, auto, discTracker);
        } catch (err) { btn.disabled = false; fail(err); }
      };
    });
  return sheet;
}
