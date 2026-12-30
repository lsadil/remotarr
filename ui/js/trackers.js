import { arr } from "./state.js";

export const trackerName = (n) => n.replace(/ \(Prowlarr\)$/, "");
const REASONS = [
  [/captcha|cloudflare/i, "blocked by Cloudflare"],
  [/time[d-]? ?out/i, "timed out"],
  [/limit|\b429\b/i, "too many requests"],
  [/api key|credentials|\b40[13]\b/i, "login refused"],
  [/\b5\d\d\b|server is/i, "server error"],
  [/unable to connect|connection|dns|name or service|no such host|refused/i, "can't connect"],
];
// addresses can hold digits or words that look like a reason
const reasonIn = (text) => REASONS.find(([re]) => re.test(text.replace(/https?:\/\/[^\s\]]+/g, "")))?.[1];

/** Trackers Sonarr/Radarr stopped using after failures: [{indexer, name, reason}]. */
export async function trackersDown(service) {
  try {
    const health = (await arr(service, "get", "/api/v3/health")).filter((h) => /^Indexer(LongTerm)?StatusCheck$/.test(h.source));
    if (!health.length) return [];
    const [indexers, log] = await Promise.all([
      arr(service, "get", "/api/v3/indexer"),
      arr(service, "get", "/api/v3/log", { query: { page: 1, pageSize: 100, sortKey: "time", sortDirection: "descending", level: "warn" } }).catch(() => null),
    ]);
    const used = indexers.filter((i) => i.enableInteractiveSearch);
    // an "error" means all of them, and names none
    const down = used.filter((i) => health.some((h) => h.type === "error" || h.message.includes(i.name)));
    return down.map((i) => {
      const line = log?.records?.find((r) => r.message?.includes(i.name) && reasonIn(r.message));
      return { indexer: i, name: trackerName(i.name), reason: line ? reasonIn(line.message) : "recent failures" };
    });
  } catch { return []; }
}

/** A passed test makes Sonarr/Radarr use the tracker again; returns those still failing. */
export async function retestTrackers(service, down) {
  const res = await Promise.allSettled(down.map((d) => arr(service, "post", "/api/v3/indexer/test", { body: d.indexer })));
  return down.map((d, i) => res[i].status === "rejected" && { ...d, reason: reasonIn(String(res[i].reason)) || "still failing" }).filter(Boolean);
}
export const downText = (down) => `Unavailable: ${down.map((d) => `${d.name} (${d.reason})`).join(", ")}`;
export const stillDownText = (down) => `${down.map((d) => d.name).join(", ")} ${down.length > 1 ? "are" : "is"} still unavailable`;
