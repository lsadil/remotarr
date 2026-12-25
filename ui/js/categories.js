import { esc, size, isFuture } from "./core.js";
import { arr, categories } from "./state.js";
import { openSeries, openMovie } from "./media-pages.js";
import { openReleases } from "./releases.js";

const missingOf = (i) => Math.max(0, (i.statistics?.episodeCount ?? 0) - (i.statistics?.episodeFileCount ?? 0));
const released = (i) => !isFuture(i.digitalRelease || i.physicalRelease || i.inCinemas);

const CATEGORIES = [
  {
    id: "shows", label: "Shows", noun: "show", service: "sonarr", icon: "tv",
    list: "/api/v3/series", lookup: "/api/v3/series/lookup", add: "/api/v3/series",
    open: (id, season) => openSeries(id, season),
    missing: missingOf,
    progress: (i) => (i.statistics?.episodeCount ? (i.statistics.episodeFileCount ?? 0) / i.statistics.episodeCount : 0),
    line: (i) => `${i.statistics?.episodeFileCount ?? 0}/${i.statistics?.episodeCount ?? 0} episodes · ${size(i.statistics?.sizeOnDisk)}`,
    tags: (i) => (i.status === "continuing" ? `<span class="tag">Continuing</span>` : ""),
    filters: [["missing", "Missing episodes", (i) => missingOf(i) > 0], ["continuing", "Continuing", (i) => i.status === "continuing"]],
    sorts: { missing: { label: "Missing episodes", asc: false, cmp: (a, b) => missingOf(a) - missingOf(b) } },
    badges: "Missing episodes and downloads",
    lookupLine: (r) => `${r.year || ""} · ${esc(r.network || "")} · ${r.statistics?.seasonCount ?? r.seasons?.filter((s) => s.seasonNumber > 0).length ?? 0} seasons`,
    addFields: `<mdui-select id="add-mon" variant="outlined" label="Monitor" value="latestSeason">
      <mdui-menu-item value="all">All episodes</mdui-menu-item><mdui-menu-item value="future">Future episodes only</mdui-menu-item>
      <mdui-menu-item value="latestSeason">Latest season</mdui-menu-item><mdui-menu-item value="firstSeason">First season</mdui-menu-item>
      <mdui-menu-item value="missing">Missing episodes</mdui-menu-item><mdui-menu-item value="none">Nothing (just add)</mdui-menu-item></mdui-select>`,
    addBody: (body, el, auto) => {
      body.seasonFolder = true;
      body.addOptions = { monitor: el.querySelector("#add-mon").value, searchForMissingEpisodes: auto, searchForCutoffUnmetEpisodes: false };
    },
    afterAdd: (added, auto, tracker) => {
      const seasons = (added.seasons || []).filter((s) => s.seasonNumber > 0);
      const latest = seasons.length ? Math.max(...seasons.map((s) => s.seasonNumber)) : 1;
      const page = openSeries(added.id, latest);
      if (!auto) setTimeout(() => openReleases("sonarr", { seriesId: added.id, seasonNumber: latest }, `${added.title} · Season ${latest}`, tracker, page), 400);
    },
  },
  {
    id: "movies", label: "Movies", noun: "movie", service: "radarr", icon: "movie",
    list: "/api/v3/movie", lookup: "/api/v3/movie/lookup", add: "/api/v3/movie",
    open: (id) => openMovie(id),
    progress: (i) => (i.hasFile ? 1 : 0),
    line: (i) => (i.hasFile ? `${size(i.sizeOnDisk)} · ${esc(i.movieFile?.quality?.quality?.name || "")}` : released(i) ? "Missing" : "Not released"),
    tags: () => "",
    filters: [["downloaded", "Downloaded", (i) => i.hasFile], ["released", "Released", released]],
    sorts: {},
    badges: "Downloads",
    lookupLine: (r) => `${r.year || ""} · ${r.runtime ? r.runtime + " min" : ""} · ${esc(r.studio || "")}`,
    addFields: "",
    addBody: (body, el, auto) => { body.minimumAvailability = "announced"; body.addOptions = { searchForMovie: auto, monitor: "movieOnly" }; },
    afterAdd: (added, auto, tracker) => {
      const page = openMovie(added.id);
      if (!auto) setTimeout(() => openReleases("radarr", { movieId: added.id }, added.title, tracker, page), 400);
    },
  },
];
categories.push(...CATEGORIES);

export const category = (id) => categories.find((c) => c.id === id) || categories[0];
export const addToArr = (cat, body) => arr(cat.service, "post", cat.add, { body });
