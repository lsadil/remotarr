import { $, $$, icon, slotIcon, esc, posterImg, snack, fail, spinner, loading, empty, showError, load, save, renderTabs, pager, paint } from "./core.js";
import { settings, arr, cache, cached, kinds } from "./state.js";
import { back, openSheet } from "./overlays.js";
import { registerView } from "./nav.js";
import { onSearch } from "./search.js";
import { trackerName } from "./trackers.js";
import { category, addToArr } from "./categories.js";
import { openUrl } from "./settings-page.js";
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
const nouns = () => kinds().map((k) => category(k).noun + "s").join(" and ");
const tile = (m, i) => `<div class="tile comfortable" data-suggested="${i}">${posterImg(m, "cover-img")}<div class="t-title"><span>${esc(m.title)}</span></div></div>`;
const suggested = {};
async function discoverPrompt(kind = discKind) {
  if (!kind || results[kind]) return;
  const list = discTabs.page(kind), cat = category(kind);
  if (!suggested[kind]) loading(list);
  const groups = await cached("suggest-" + kind, cat.suggest).catch(() => []);
  if (results[kind]) return;
  if (!groups.length) {
    delete suggested[kind];
    paint(list, empty("search", `No suggestions right now. Use the search icon to find a ${cat.noun}.`));
    return;
  }
  suggested[kind] = groups.flatMap(([, l]) => l);
  paint(list, groups.map(([title, l]) => `<div class="section-title">${title}</div><div class="lib-grid">${l.map((m) => tile(m, suggested[kind].indexOf(m))).join("")}</div>`).join("")
    + (cat.suggestSource ? `<p class="hint credit">Suggestions from <a href="${cat.suggestSource.url}">${cat.suggestSource.name}</a></p>` : ""));
}
const discTabs = pager($("#disc-tabs"), $("#disc-list"), (v) => { setDiscKind(v); loadTrackerChips(); });
function discoverUseKinds(k) {
  if (!k.includes(discKind)) setDiscKind(k[0] ?? null);
  renderTabs($("#disc-tabs"), k.map((id) => [id, category(id).label]), discKind);
  discTabs.set(discKind);
}
registerView("discover", { title: "Discover", show: () => { loadTrackerChips(); kinds().forEach((k) => discoverPrompt(k)); }, services: discoverUseKinds, search: true });
onSearch("discover", {
  placeholder: () => `Search ${nouns()}`,
  submit: (term) => { if (term) kinds().forEach((k) => searchDiscover(k, term)); },
  cleared: () => kinds().forEach((k) => { if (results[k]) { delete results[k]; discoverPrompt(k); } }),
});

async function searchDiscover(kind, term) {
  const list = discTabs.page(kind), cat = category(kind), search = results[kind] = [];
  paint(list, spinner());
  try {
    const found = await arr(cat.service, "get", cat.lookup, { query: { term } });
    if (results[kind] !== search) return;
    results[kind] = found;
    drawResults(kind);
  } catch (err) { if (results[kind] === search) showError(list, "search", err, () => searchDiscover(kind, term)); }
}
function drawResults(kind) {
  const list = discTabs.page(kind), cat = category(kind), found = results[kind];
  if (!found.length) { paint(list, empty("search", `No ${cat.noun}s found`)); return; }
  paint(list, `<div class="list">${found.slice(0, 30).map((r, i) => {
      const inLib = r.id > 0;
      const sub = cat.lookupLine(r);
      return `<button class="row click" data-i="${i}">${posterImg(r)}
        <div class="grow"><div class="title-m ellipsis">${esc(r.title)}</div><div class="body-s">${sub}</div>
        <div class="meta">${inLib ? `<span class="tag ok">In library</span>` : `<span class="tag accent">${icon("add").replace('class="i"', 'class="i" style="width:14px;height:14px;margin-right:2px"')}Add</span>`}</div>
        <div class="body-s" style="margin-top:6px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(r.overview || "")}</div></div>
      </button>`;
    }).join("")}</div>`);
}

$("#disc-list").addEventListener("click", async (e) => {
  const link = e.target.closest(".credit a");
  if (link) { e.preventDefault(); return openUrl(link.href); }
  const r = e.target.closest("[data-i], [data-suggested]"); if (!r) return;
  const kind = r.closest("[data-pane]").dataset.pane, cat = category(kind);
  let item = r.dataset.i ? results[kind][+r.dataset.i] : suggested[kind][+r.dataset.suggested];
  if (item.id > 0) return cat.open(item.id);
  if (r.classList.contains("busy")) return;
  r.classList.add("busy");
  try {
    if (r.dataset.suggested && cat.resolve) item = await cat.resolve(item);
    await openAddSheet(kind, item);
  } catch (err) { fail(err); }
  r.classList.remove("busy");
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
    <div class="hero">${posterImg(item)}<div class="grow"><div class="title-l">${esc(item.title)}</div><div class="body-s">${cat.lookupLine(item)}</div></div></div>
    ${item.overview ? `<p class="overview body-m">${esc(item.overview)}</p>` : ""}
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
          item.id = added.id;
          if (results[kind]) drawResults(kind);
          else { delete cache["suggest-" + kind]; discoverPrompt(kind); }
          window.dispatchEvent(new Event("remotarr:library-changed"));
          cat.afterAdd(added, auto, discTracker);
        } catch (err) { btn.disabled = false; fail(err); }
      };
    });
  return sheet;
}
