const API = "https://api.tvmaze.com/schedule";
const DAY = 86400000;
const day = (ago) => new Date(Date.now() - ago * DAY).toISOString().slice(0, 10);

/** Shows with an episode in the last week, most popular first. Sonarr has no suggestions of its own. */
export async function airingShows() {
  const queries = Array.from({ length: 7 }, (_, i) => [`/web?date=${day(i)}`, `?country=US&date=${day(i)}`]).flat();
  const lists = await Promise.all(queries.map((q) => fetch(API + q).then((r) => (r.ok ? r.json() : [])).catch(() => [])));
  const shows = new Map();
  for (const e of lists.flat()) {
    const show = e.show || e._embedded.show;
    if (!shows.has(show.id)) shows.set(show.id, { show, days: new Set() });
    shows.get(show.id).days.add(e.airdate);
  }
  if (!shows.size) throw new Error("TVmaze can't be reached");
  const isNew = day(60);
  return [...shows.values()]
    // on 3 or more days of the week: a daily soap
    .filter(({ show, days }) => days.size < 3 && ["Scripted", "Animation"].includes(show.type) && show.externals?.thetvdb && show.image)
    .sort((a, b) => b.show.weight - a.show.weight)
    .map(({ show }) => ({ title: show.name, tvdbId: show.externals.thetvdb, isNew: show.premiered >= isNew, images: [{ coverType: "poster", remoteUrl: show.image.medium }] }));
}
