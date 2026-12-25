// Patch notes for a release tag, from the Conventional Commits since the previous tag.
// Usage: node .github/scripts/release-notes.mjs v0.3.0 > notes.md
import { execFileSync } from "node:child_process";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const tag = process.argv[2];
if (!tag) throw new Error("usage: release-notes.mjs <tag>");

let prev = "";
try { prev = git("describe", "--tags", "--abbrev=0", "--match", "v*", `${tag}^`); } catch { /* first release */ }

const SECTIONS = [
  ["breaking", "Breaking changes"],
  ["feat", "Features"],
  ["fix", "Bug fixes"],
  ["perf", "Performance"],
  ["refactor", "Refactoring"],
  ["docs", "Documentation"],
  ["ci", "Build & CI"],
  ["other", "Other changes"],
];
const typeSection = { build: "ci", chore: "other", style: "other", test: "other", revert: "other" };

const range = prev ? `${prev}..${tag}` : tag;
const log = git("log", "--no-merges", "--format=%h%x1f%s%x1f%b%x1e", range);
const groups = Object.fromEntries(SECTIONS.map(([k]) => [k, []]));
for (const entry of log.split("\x1e").map((e) => e.trim()).filter(Boolean)) {
  const [hash, subject, body = ""] = entry.split("\x1f");
  const m = /^(\w+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/.exec(subject);
  if (m && m[1] === "chore" && m[2] === "release") continue; // version bumps
  const line = m ? `- ${m[2] ? `**${m[2]}:** ` : ""}${m[4]} (${hash})` : `- ${subject} (${hash})`;
  const breaking = m && (m[3] || /^BREAKING[ -]CHANGE:/m.test(body));
  const type = m ? m[1].toLowerCase() : "other";
  groups[breaking ? "breaking" : groups[type] ? type : typeSection[type] || "other"].push(line);
}

const out = SECTIONS.filter(([k]) => groups[k].length).map(([k, title]) => `## ${title}\n\n${groups[k].join("\n")}`);
const repo = process.env.GITHUB_REPOSITORY;
if (prev && repo) out.push(`**Full changelog:** https://github.com/${repo}/compare/${prev}...${tag}`);
console.log(out.join("\n\n") || "No changes.");
