import { esc, size, isFuture, epCode, fmtDate, slotIcon, dots, plural } from "./core.js";
import { arr, categories } from "./state.js";
import { openSeries, openMovie } from "./media-pages.js";
import { libItems } from "./library.js";
import { openReleases } from "./releases.js";
import { airingShows } from "./tvmaze.js";

const missingOf = (i) => Math.max(0, (i.statistics?.episodeCount ?? 0) - (i.statistics?.episodeFileCount ?? 0));
const released = (i) => !isFuture(i.digitalRelease || i.physicalRelease || i.inCinemas);
const epLine = (e) => `${epCode(e.seasonNumber, e.episodeNumber)} · ${esc(e.title || "TBA")}`;
const RELEASES = [["inCinemas", "In cinemas"], ["digitalRelease", "Digital release"], ["physicalRelease", "Physical release"]];

const CATEGORIES = [
  {
    id: "shows", label: "Shows", noun: "show", unit: "episode", service: "sonarr", icon: "tv",
    list: "/api/v3/series", lookup: "/api/v3/series/lookup", add: "/api/v3/series",
    open: (id, season) => openSeries(id, season),
    missing: missingOf,
    progress: (i) => (i.statistics?.episodeCount ? (i.statistics.episodeFileCount ?? 0) / i.statistics.episodeCount : 0),
    line: (i) => dots(`${i.statistics?.episodeFileCount ?? 0}/${plural(i.statistics?.episodeCount ?? 0, "episode")}`, i.statistics?.sizeOnDisk && size(i.statistics.sizeOnDisk)),
    tags: (i) => (i.status === "continuing" ? `<span class="tag">Continuing</span>` : ""),
    filters: [["missing", "Missing episodes", (i) => missingOf(i) > 0], ["continuing", "Continuing", (i) => i.status === "continuing"]],
    sorts: { missing: { label: "Missing episodes", asc: false, cmp: (a, b) => missingOf(a) - missingOf(b) } },
    badges: "Missing episodes and downloads",
    autoHint: "Best release from any tracker, now and for new episodes",
    suggest: async () => {
      const [shows, ...known] = await Promise.all([airingShows(), arr("sonarr", "get", "/api/v3/series"), arr("sonarr", "get", "/api/v3/importlistexclusion")]);
      const skip = new Set(known.flat().map((s) => s.tvdbId)), list = shows.filter((s) => !skip.has(s.tvdbId)), now = list.slice(0, 18);
      return [["Popular now", now], ["New shows", list.filter((s) => s.isNew && !now.includes(s)).slice(0, 9)]].filter(([, l]) => l.length);
    },
    suggestSource: { name: "TVmaze", url: "https://www.tvmaze.com" },
    resolve: async (s) => {
      const [found] = await arr("sonarr", "get", "/api/v3/series/lookup", { query: { term: `tvdb:${s.tvdbId}` } });
      if (!found) throw new Error(`Sonarr can't find ${s.title}`);
      return found;
    },
    lookupLine: (r) => dots(r.year, esc(r.network || ""), plural(r.statistics?.seasonCount ?? r.seasons?.filter((s) => s.seasonNumber > 0).length ?? 0, "season")),
    addFields: `<mdui-select id="add-mon" variant="outlined" label="Monitor" value="latestSeason">${slotIcon("expand", "end-icon")}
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
    calendar: {
      query: { includeSeries: true },
      entries: (e, q) => [{ date: e.airDateUtc, media: e.series || {}, title: e.series?.title, sub: epLine(e), hasFile: e.hasFile, dl: q["ep" + e.id], id: e.seriesId, season: e.seasonNumber }],
    },
    wanted: async () => {
      const r = await arr("sonarr", "get", "/api/v3/wanted/missing", { query: { page: 1, pageSize: 1000, monitored: true, sortKey: "episodes.airDateUtc", sortDirection: "descending" } });
      const eps = (r.records || []).sort((a, b) => new Date(b.airDateUtc) - new Date(a.airDateUtc));
      const byShow = Map.groupBy(eps, (e) => e.seriesId), shows = await libItems("shows", [...byShow.keys()]);
      return { total: r.totalRecords ?? eps.length, loaded: eps.length, items: [...byShow].map(([id, list]) => {
        const media = shows.find((s) => s.id === id) || {}, [e] = list, one = list.length === 1;
        return { media, title: media.title, id, season: e.seasonNumber, count: list.length,
          sub: one ? `${epLine(e)} · ${fmtDate(e.airDateUtc)}` : `${list.length} episodes · latest ${epCode(e.seasonNumber, e.episodeNumber)}, ${fmtDate(e.airDateUtc)}`,
          search: one ? { name: "EpisodeSearch", episodeIds: [e.id] } : { name: "MissingEpisodeSearch", seriesId: id, monitored: true } };
      }) };
    },
    searchAll: { name: "MissingEpisodeSearch", monitored: true },
    queue: {
      query: { includeSeries: true, includeEpisode: true },
      row: (x) => ({ media: x.series || {}, what: x.episode ? epLine(x.episode) : "", id: x.seriesId, season: x.episode?.seasonNumber }),
    },
  },
  {
    id: "movies", label: "Movies", noun: "movie", unit: "movie", service: "radarr", icon: "movie",
    list: "/api/v3/movie", lookup: "/api/v3/movie/lookup", add: "/api/v3/movie",
    open: (id) => openMovie(id),
    progress: (i) => (i.hasFile ? 1 : 0),
    line: (i) => (i.hasFile ? dots(size(i.sizeOnDisk), esc(i.movieFile?.quality?.quality?.name || "")) : released(i) ? "Missing" : "Not released"),
    tags: () => "",
    filters: [["downloaded", "Downloaded", (i) => i.hasFile], ["released", "Released", released]],
    sorts: {},
    badges: "Downloads",
    autoHint: "Best release from any tracker, as soon as there is one",
    suggest: async () => {
      const list = (await arr("radarr", "get", "/api/v3/importlist/movie", { query: { includeRecommendations: true, includeTrending: true, includePopular: true } }))
        .filter((m) => !m.isExisting && !m.isExcluded);
      const now = list.filter((m) => m.isTrending || m.isPopular).sort((a, b) => b.popularity - a.popularity);
      return [["Popular now", now.slice(0, 18)], ["Similar to your library", list.filter((m) => !now.includes(m)).slice(0, 30)]].filter(([, l]) => l.length);
    },
    lookupLine: (r) => dots(r.year, r.runtime && `${r.runtime} min`, esc(r.studio || "")),
    addFields: "",
    addBody: (body, el, auto) => { body.minimumAvailability = "announced"; body.addOptions = { searchForMovie: auto, monitor: "movieOnly" }; },
    afterAdd: (added, auto, tracker) => {
      const page = openMovie(added.id);
      if (!auto) setTimeout(() => openReleases("radarr", { movieId: added.id }, added.title, tracker, page), 400);
    },
    calendar: {
      query: {},
      entries: (m, q, from, to) => RELEASES.filter(([k]) => m[k] && m[k] >= from && m[k] <= to)
        .map(([k, label]) => ({ date: m[k], media: m, title: m.title, sub: label, hasFile: m.hasFile, dl: q[m.id], id: m.id })),
    },
    wanted: async () => {
      const list = (await arr("radarr", "get", "/api/v3/movie")).filter((m) => m.monitored && !m.hasFile && m.isAvailable).sort((a, b) => a.title.localeCompare(b.title));
      return { total: list.length, loaded: list.length, items: list.map((m) => ({ media: m, title: m.title, sub: `${m.year || ""}`, id: m.id, search: { name: "MoviesSearch", movieIds: [m.id] } })) };
    },
    searchAll: { name: "MissingMoviesSearch" },
    queue: {
      query: { includeMovie: true },
      row: (x) => ({ media: x.movie || {}, what: String(x.movie?.year || ""), id: x.movieId }),
    },
  },
];
categories.push(...CATEGORIES);

export const category = (id) => categories.find((c) => c.id === id) || categories[0];
export const addToArr = (cat, body) => arr(cat.service, "post", cat.add, { body });
