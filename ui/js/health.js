import { $, esc, icon, size, spinner, fold } from "./core.js";
import { arr, has } from "./state.js";
import { openPage } from "./overlays.js";
import { testConnections } from "./settings-page.js";
import { dismiss, restore, isDismissed, forgetEnded, trackerKey } from "./dismissed.js";

const NAMES = { sonarr: "Sonarr", radarr: "Radarr" };

// Named trackers get a key each: the list and the "for more than 6 hours" wording change while the problem stays the same.
function warningKeys(source, h) {
  const names = /^Indexer(LongTerm)?StatusCheck$/.test(h.source) && h.message.match(/: (.+)$/)?.[1];
  return names ? names.split(", ").map(trackerKey) : [`${source}|${h.message}`];
}

export async function fetchHealth() {
  const ids = Object.keys(NAMES).filter((id) => has[id]());
  const res = await Promise.allSettled(ids.map((id) => Promise.all(["health", "rootfolder", "diskspace"].map((p) => arr(id, "get", `/api/v3/${p}`)))));
  const issues = [], media = new Map();
  let system = null;
  res.forEach((r, i) => {
    const source = NAMES[ids[i]];
    if (r.status === "rejected") return issues.push({ type: "error", source, message: String(r.reason), keys: [] });
    const [health, roots, disks] = r.value;
    health.forEach((h) => issues.push({ type: h.type, source, message: h.message, keys: warningKeys(source, h) }));
    roots.forEach((f) => media.set(f.freeSpace, [...(media.get(f.freeSpace) || []), f.path]));
    system ||= disks.find((d) => d.path === "/" && d.totalSpace);
  });
  if (res.length && res.every((r) => r.status === "fulfilled")) forgetEnded(issues.flatMap((x) => x.keys));
  return { issues, media: [...media].map(([free, paths]) => ({ free, paths })), system };
}

export async function healthPage(c) {
  c.innerHTML = `<div class="section-title">Services</div><div class="list" data-out></div><div data-rest>${spinner()}</div>`;
  testConnections($("[data-out]", c));
  const { issues: all, media, system } = await fetchHealth();
  const issues = all.filter((x) => !/unreachable|rejected the API key/.test(x.message)); // already shown under Services
  const used = system && 1 - system.freeSpace / system.totalSpace;
  const rest = $("[data-rest]", c);
  const row = (x, action) => `<div class="row" style="align-items:flex-start">
    <span class="tag ${x.type === "error" ? "warn" : ""}">${esc(x.source)}</span><div class="grow body-m">${esc(x.message)}</div>${action}</div>`;
  const draw = () => {
    const shown = issues.filter((x) => !isDismissed(x.keys)), hidden = issues.filter((x) => isDismissed(x.keys));
    const open = !!$(".fold.open", rest);
    rest.innerHTML = `
    ${shown.length ? `<div class="section-title">Warnings</div><div class="list">${shown.map((x) => row(x, x.keys.length
      ? `<mdui-button-icon class="row-action" data-dismiss="${issues.indexOf(x)}" aria-label="Dismiss">${icon("close")}</mdui-button-icon>` : "")).join("")}</div>` : ""}
    ${hidden.length ? `<div style="margin-top:16px">${fold("Dismissed warnings", `${hidden.length} hidden`, `<div class="list">${hidden.map((x) => row(x,
      `<mdui-button class="row-action" variant="text" data-restore="${issues.indexOf(x)}">Show again</mdui-button>`)).join("")}</div>`, { open })}</div>` : ""}
    ${media.length || system ? `<div class="section-title">Storage</div><div class="list">
      ${media.map((m) => `<div class="row"><div class="grow"><div class="title-s">Media</div><div class="body-s">${m.paths.map(esc).join("<br>")}</div></div><span class="body-m">${size(m.free)} free</span></div>`).join("")}
      ${system ? `<div class="row"><div class="grow"><div class="title-s">System disk</div><div class="body-s">${size(system.freeSpace)} free of ${size(system.totalSpace)}</div>
        <mdui-linear-progress value="${used}" max="1" class="${used > 0.9 ? "full" : ""}"></mdui-linear-progress></div></div>` : ""}</div>` : ""}`;
  };
  rest.onclick = (e) => {
    const b = e.target.closest("[data-dismiss], [data-restore]"); if (!b) return;
    if (b.dataset.dismiss) dismiss(issues[+b.dataset.dismiss].keys, draw);
    else restore(issues[+b.dataset.restore].keys);
    draw();
  };
  draw();
}
export const openHealth = () => openPage("Server health", healthPage);
