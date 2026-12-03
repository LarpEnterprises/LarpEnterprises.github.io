// Regenerates src/data/stats.json from the GitHub API.
// Locally it uses your `gh` login; in GitHub Actions it uses GH_TOKEN.
// Run: npm run stats
//
// If any repo's contributor stats aren't ready after retrying, the script exits
// without writing, so the last good stats.json is kept.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const ORG = "LarpEnterprises";
const SKIP = new Set([".github", `${ORG}.github.io`]);

const gh = (path) => {
  const out = execFileSync("gh", ["api", path], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  return out ? JSON.parse(out) : null;
};
// Like gh(), but returns null on 404 (e.g. a repo with no releases yet).
const ghMaybe = (path) => {
  try { return gh(path); } catch { return null; }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// stats/contributors answers 202 (empty body) while GitHub computes it, so retry.
async function contributors(repo) {
  for (let i = 0; i < 10; i++) {
    const data = gh(`repos/${ORG}/${repo}/stats/contributors`);
    if (Array.isArray(data)) return data;
    await sleep(3000);
  }
  throw new Error(`${repo}: contributor stats still not ready after 30s. Keeping the existing stats.json.`);
}

const team = JSON.parse(readFileSync("src/data/team.json", "utf8"));
const members = Object.fromEntries(
  team.map(({ login }) => [login.toLowerCase(), { login, commits: 0, additions: 0, deletions: 0, repos: [] }])
);

const repos = gh(`orgs/${ORG}/repos?type=public&per_page=100`).filter((r) => !r.fork && !SKIP.has(r.name));
const repoMeta = {};

for (const r of repos) {
  repoMeta[r.name] = {
    description: r.description,
    language: r.language,
    stars: r.stargazers_count,
    pushedAt: r.pushed_at,
    url: r.html_url,
    release: null,
  };
  const rel = ghMaybe(`repos/${ORG}/${r.name}/releases/latest`);
  if (rel) repoMeta[r.name].release = { tag: rel.tag_name, url: rel.html_url, publishedAt: rel.published_at };
  for (const c of await contributors(r.name)) {
    const m = members[c.author?.login?.toLowerCase()];
    if (!m) continue;
    m.commits += c.total;
    for (const w of c.weeks) { m.additions += w.a; m.deletions += w.d; }
    if (c.total) m.repos.push(r.name);
  }
}

const people = Object.values(members);
const stats = {
  generatedAt: new Date().toISOString(),
  totals: {
    members: people.length,
    repos: repos.length,
    commits: people.reduce((s, m) => s + m.commits, 0),
    lines: people.reduce((s, m) => s + m.additions + m.deletions, 0),
  },
  members: people,
  repos: repoMeta,
};
writeFileSync("src/data/stats.json", JSON.stringify(stats, null, 2) + "\n");
console.log(`Wrote src/data/stats.json: ${stats.totals.commits} commits, ${stats.totals.lines} lines across ${repos.length} repo(s).`);
