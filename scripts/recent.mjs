// Rewrites the "Recently updated" list in README.md from the GitHub API.
// Run daily by .github/workflows/recent.yml; GITHUB_TOKEN is used if set.
import { readFileSync, writeFileSync } from "node:fs";

const USER = "FinexSSS";
const SKIP = new Set([USER, `${USER}.github.io`]);
const START = "<!-- recent:start -->";
const END = "<!-- recent:end -->";

const headers = { Accept: "application/vnd.github+json", "User-Agent": "profile-readme" };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

const response = await fetch(`https://api.github.com/users/${USER}/repos?sort=pushed&per_page=30`, { headers });
if (!response.ok) throw new Error(`GitHub API: ${response.status}`);
const repos = (await response.json()).filter((r) => !r.fork && !r.archived && !SKIP.has(r.name)).slice(0, 5);

const lines = repos.map((r) => {
  const date = r.pushed_at.slice(0, 10);
  const description = r.description ? ` · ${r.description}` : "";
  return `- [${r.name}](${r.html_url})${description} <sub>(${date})</sub>`;
});

const readme = readFileSync("README.md", "utf8");
const start = readme.indexOf(START);
const end = readme.indexOf(END);
if (start < 0 || end < start) throw new Error("README markers not found");
const updated = `${readme.slice(0, start + START.length)}\n${lines.join("\n")}\n${readme.slice(end)}`;
if (updated !== readme) writeFileSync("README.md", updated);
console.log(updated === readme ? "no change" : `updated ${lines.length} entries`);
