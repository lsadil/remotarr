import { $, $$, icon, esc, posterImg, empty, spinner, segmented } from "./core.js";
import { arr, has } from "./state.js";
import { openSeries, openMovie, loadQueue } from "./library.js";
import { livePct } from "./live.js";

const DAY = 86400000;
const SECTIONS = { upcoming: loadUpcoming };
let section = "upcoming";

export function loadActivity() {
  const seg = $('[data-seg="act"]');
  const shown = $$("button", seg).filter((b) => SECTIONS[b.dataset.v]);
  $$("button", seg).forEach((b) => (b.hidden = !SECTIONS[b.dataset.v]));
  seg.hidden = shown.length < 2;
  SECTIONS[section]($("#act-list"));
}
segmented($('[data-seg="act"]'), (v) => { section = v; loadActivity(); });

const dayLabel = (d) => {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - today) / DAY);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return new Date(d).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
};
const time = (d) => new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const epCode = (e) => `S${String(e.seasonNumber).padStart(2, "0")}E${String(e.episodeNumber).padStart(2, "0")}`;

function statusTag(hasFile, dl, date) {
  if (hasFile) return `<span class="tag ok">Downloaded</span>`;
  if (dl) return `<span class="tag accent" data-hash="${dl.hash}" data-short>${Math.round(livePct(dl) * 100)}%</span>`;
  if (new Date(date) <= new Date()) return `<span class="tag warn">Missing</span>`;
  return `<span class="tag">${time(date)}</span>`;
}

async function loadUpcoming(el) {
  el.innerHTML = spinner();
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const from = new Date(+start - DAY).toISOString(), to = new Date(+start + 22 * DAY).toISOString();
  const jobs = [];
  if (has.sonarr()) {
    jobs.push(Promise.all([
      arr("sonarr", "get", "/api/v3/calendar", { query: { start: from, end: to, includeSeries: true, unmonitored: false } }),
      loadQueue("sonarr"),
    ]).then(([eps, q]) => eps.map((e) => ({ date: e.airDateUtc, html: row(e.series || {}, e.series?.title, `${epCode(e)} · ${esc(e.title || "TBA")}`,
      statusTag(e.hasFile, q["ep" + e.id], e.airDateUtc), `data-series="${e.seriesId}" data-season="${e.seasonNumber}"`) }))));
  }
  if (has.radarr()) {
    const kinds = [["inCinemas", "In cinemas"], ["digitalRelease", "Digital release"], ["physicalRelease", "Physical release"]];
    jobs.push(Promise.all([
      arr("radarr", "get", "/api/v3/calendar", { query: { start: from, end: to, unmonitored: false } }),
      loadQueue("radarr"),
    ]).then(([movies, q]) => movies.flatMap((m) => kinds.filter(([k]) => m[k] && m[k] >= from && m[k] <= to)
      .map(([k, label]) => ({ date: m[k], html: row(m, m.title, label, statusTag(m.hasFile, q[m.id], m[k]), `data-movie="${m.id}"`) })))));
  }
  const results = await Promise.allSettled(jobs);
  const failed = results.find((r) => r.status === "rejected");
  const entries = results.flatMap((r) => (r.status === "fulfilled" ? r.value : [])).sort((a, b) => new Date(a.date) - new Date(b.date));
  if (!entries.length) { el.innerHTML = empty("event", failed ? esc(String(failed.reason)) : "Nothing coming up in the next three weeks"); return; }
  const days = [];
  for (const e of entries) {
    const label = dayLabel(e.date);
    if (days.at(-1)?.label !== label) days.push({ label, rows: [] });
    days.at(-1).rows.push(e.html);
  }
  el.innerHTML = days.map((d) => `<div class="section-title">${d.label}</div><div class="list">${d.rows.join("")}</div>`).join("");
}

function row(item, title, sub, tag, data) {
  return `<button class="row click" ${data}>${posterImg(item)}
    <div class="grow"><div class="title-m ellipsis">${esc(title || "")}</div><div class="body-s">${sub}</div><div class="meta">${tag}</div></div></button>`;
}

$("#act-list").addEventListener("click", (e) => {
  const r = e.target.closest(".row[data-series], .row[data-movie]"); if (!r) return;
  if (r.dataset.movie) openMovie(+r.dataset.movie);
  else openSeries(+r.dataset.series, +r.dataset.season);
});
