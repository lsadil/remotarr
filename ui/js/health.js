import { $, esc, size, spinner } from "./core.js";
import { arr, has } from "./state.js";
import { openPage } from "./overlays.js";
import { testConnections } from "./settings-page.js";

const NAMES = { sonarr: "Sonarr", radarr: "Radarr" };

export async function fetchHealth() {
  const ids = Object.keys(NAMES).filter((id) => has[id]());
  const res = await Promise.allSettled(ids.map((id) => Promise.all(["health", "rootfolder", "diskspace"].map((p) => arr(id, "get", `/api/v3/${p}`)))));
  const issues = [], media = new Map();
  let system = null;
  res.forEach((r, i) => {
    const source = NAMES[ids[i]];
    if (r.status === "rejected") return issues.push({ type: "error", source, message: String(r.reason) });
    const [health, roots, disks] = r.value;
    health.forEach((h) => issues.push({ type: h.type, source, message: h.message }));
    roots.forEach((f) => media.set(f.freeSpace, [...(media.get(f.freeSpace) || []), f.path]));
    system ||= disks.find((d) => d.path === "/" && d.totalSpace);
  });
  return { issues, media: [...media].map(([free, paths]) => ({ free, paths })), system };
}

export async function healthPage(c) {
  c.innerHTML = `<div class="section-title">Services</div><div class="list" data-out></div><div data-rest>${spinner()}</div>`;
  testConnections($("[data-out]", c));
  const { issues: all, media, system } = await fetchHealth();
  const issues = all.filter((x) => !/unreachable|rejected the API key/.test(x.message)); // already shown under Services
  const used = system && 1 - system.freeSpace / system.totalSpace;
  $("[data-rest]", c).innerHTML = `
    ${issues.length ? `<div class="section-title">Warnings</div><div class="list">${issues.map((x) => `<div class="row" style="align-items:flex-start">
      <span class="tag ${x.type === "error" ? "warn" : ""}">${esc(x.source)}</span><div class="grow body-m">${esc(x.message)}</div></div>`).join("")}</div>` : ""}
    ${media.length || system ? `<div class="section-title">Storage</div><div class="list">
      ${media.map((m) => `<div class="row"><div class="grow"><div class="title-s">Media</div><div class="body-s">${m.paths.map(esc).join("<br>")}</div></div><span class="body-m">${size(m.free)} free</span></div>`).join("")}
      ${system ? `<div class="row"><div class="grow"><div class="title-s">System disk</div><div class="body-s">${size(system.freeSpace)} free of ${size(system.totalSpace)}</div>
        <mdui-linear-progress value="${used}" max="1" class="${used > 0.9 ? "full" : ""}"></mdui-linear-progress></div></div>` : ""}</div>` : ""}`;
}
export const openHealth = () => openPage("Server health", healthPage);
