// Regenerates src/data/stats.json from the GitHub API.
// Locally it uses your `gh` login; in GitHub Actions it uses GH_TOKEN.
// Run: npm run stats
//
// It collects:
//   - per-person commits and lines (all time and the past 30 days) for the crew leaderboard
//   - each repo's stars and last push, for the projects list
//   - recent activity across the org: releases, merged pull requests, new issues and
//     commits pushed straight to the main branch
//
// If any repo's contributor stats aren't ready after retrying, the script exits
// without writing, so the last good stats.json is kept.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const ORG = "LarpEnterprises";
// Repos left out of the crew's commit and line counts. The website's own history is
// mostly generated files (package-lock.json), which would swamp everything else.
const NOT_COUNTED = new Set([".github", `${ORG}.github.io`]);
const ACTIVITY_LIMIT = 15;
const MONTH = 30 * 24 * 60 * 60 * 1000;

const gh = (path) => {
  const out = execFileSync("gh", ["api", path], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  return out ? JSON.parse(out) : null;
};
// Like gh(), but returns null on errors such as a 404.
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

function repoActivity(repo) {
  const items = [];

  for (const r of ghMaybe(`repos/${ORG}/${repo}/releases?per_page=10`) ?? []) {
    if (r.draft || !r.published_at) continue;
    items.push({ type: "release", repo, title: r.name || r.tag_name, tag: r.tag_name, url: r.html_url, author: r.author?.login ?? null, date: r.published_at });
  }

  for (const p of ghMaybe(`repos/${ORG}/${repo}/pulls?state=closed&sort=updated&direction=desc&per_page=20`) ?? []) {
    if (!p.merged_at) continue;
    items.push({ type: "pr", repo, title: p.title, number: p.number, url: p.html_url, author: p.user?.login ?? null, date: p.merged_at });
  }

  for (const i of ghMaybe(`repos/${ORG}/${repo}/issues?state=all&sort=created&direction=desc&per_page=20`) ?? []) {
    if (i.pull_request) continue;
    items.push({ type: "issue", repo, title: i.title, number: i.number, url: i.html_url, author: i.user?.login ?? null, date: i.created_at });
  }

  // Commits pushed straight to the main branch. Merge commits and commits that came
  // in through a pull request are skipped, since the merged PR already shows them.
  for (const c of ghMaybe(`repos/${ORG}/${repo}/commits?per_page=15`) ?? []) {
    if (c.parents.length > 1) continue;
    const prs = ghMaybe(`repos/${ORG}/${repo}/commits/${c.sha}/pulls`);
    if (prs?.length) continue;
    items.push({ type: "commit", repo, title: c.commit.message.split("\n")[0], url: c.html_url, author: c.author?.login ?? null, date: c.commit.author.date });
  }

  return items;
}

const team = JSON.parse(readFileSync("src/data/team.json", "utf8"));
const blank = () => ({ commits: 0, additions: 0, deletions: 0 });
const members = Object.fromEntries(
  team.map(({ login }) => [login.toLowerCase(), { login, ...blank(), repos: [], month: blank() }])
);

const allRepos = gh(`orgs/${ORG}/repos?type=public&per_page=100`).filter((r) => !r.fork);
const counted = allRepos.filter((r) => !NOT_COUNTED.has(r.name));
const repoMeta = {};
const since = Date.now() - MONTH;

for (const r of counted) {
  repoMeta[r.name] = {
    description: r.description,
    language: r.language,
    stars: r.stargazers_count,
    pushedAt: r.pushed_at,
    url: r.html_url,
  };
  for (const c of await contributors(r.name)) {
    const m = members[c.author?.login?.toLowerCase()];
    if (!m) continue;
    m.commits += c.total;
    for (const w of c.weeks) {
      m.additions += w.a; m.deletions += w.d;
      // Weeks start on Sunday; count a week if it ends inside the past 30 days.
      if ((w.w + 7 * 86400) * 1000 > since) {
        m.month.commits += w.c; m.month.additions += w.a; m.month.deletions += w.d;
      }
    }
    if (c.total) m.repos.push(r.name);
  }
}

const activity = allRepos
  .filter((r) => r.name !== ".github")
  .flatMap((r) => repoActivity(r.name))
  .sort((a, b) => b.date.localeCompare(a.date))
  .slice(0, ACTIVITY_LIMIT);

const people = Object.values(members);
const stats = {
  generatedAt: new Date().toISOString(),
  totals: {
    members: people.length,
    repos: counted.length,
    commits: people.reduce((s, m) => s + m.commits, 0),
    lines: people.reduce((s, m) => s + m.additions + m.deletions, 0),
  },
  members: people,
  repos: repoMeta,
  activity,
};
writeFileSync("src/data/stats.json", JSON.stringify(stats, null, 2) + "\n");
console.log(`Wrote src/data/stats.json: ${stats.totals.commits} commits, ${stats.totals.lines} lines, ${activity.length} activity items.`);
