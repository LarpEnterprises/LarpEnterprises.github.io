// Regenerates src/data/stats.json from the GitHub API.
// Locally it uses your `gh` login; in GitHub Actions it uses GH_TOKEN.
// Run: npm run stats
//
// It collects:
//   - per-person commits and lines (all time and the past 30 days) for the crew leaderboard,
//     across the default branch and every unmerged branch of every public repo. A commit
//     on several branches counts once, and branches whose PR was merged are skipped so
//     squash and rebase merges aren't counted twice.
//     Merge commits aren't counted, and generated files
//     (lock files, build output, this script's own stats.json) don't count toward lines.
//   - each repo's stars and last push, for the projects list
//   - recent activity across the org: releases, merged pull requests, new issues and
//     commits that didn't come in through a pull request (on any branch)
//
// If a request fails, the script exits without writing, so the last good
// stats.json is kept.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const ORG = "LarpEnterprises";
// Files that are generated rather than written by hand. Changes to them don't count as lines.
const GENERATED = [
  /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Cargo\.lock|composer\.lock|poetry\.lock|go\.sum)$/,
  /(^|\/)(dist|build|node_modules|vendor)\//,
  /\.min\.(js|css)$/,
  /^src\/data\/stats\.json$/,
];
const isGenerated = (file) => GENERATED.some((re) => re.test(file));
const ACTIVITY_LIMIT = 4;
const COMMIT_SCAN_LIMIT = 15;
const MONTH = 30 * 24 * 60 * 60 * 1000;

const ghAll = (path) => {
  const out = execFileSync("gh", ["api", "--paginate", "--slurp", path], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 }).trim();
  return out ? JSON.parse(out).flat() : [];
};
const gh = (path) => {
  const out = execFileSync("gh", ["api", path], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  return out ? JSON.parse(out) : null;
};
// Like gh(), but returns null on errors such as a 404.
const ghMaybe = (path) => {
  try { return gh(path); } catch { return null; }
};

// A branch whose pull request has been merged at its current head already has its work on
// the default branch. With squash or rebase merges that work has new commit IDs there, so
// the branch's original commits would be counted twice. Skip those branches unless new
// commits have landed on top since the merge.
function wasMerged(repo, branch, branchSha) {
  const prs = ghMaybe(`repos/${ORG}/${repo}/pulls?state=closed&head=${ORG}:${encodeURIComponent(branch)}&per_page=100`) ?? [];
  return prs.some((p) => p.merged_at && p.head?.sha === branchSha);
}

// Every commit on the default branch and on unmerged branches, once each. The default
// branch is listed first, so a commit that's on main and elsewhere is labelled with main.
function repoCommits(r) {
  const seen = new Map();
  const branches = ghAll(`repos/${ORG}/${r.name}/branches?per_page=100`)
    .filter((b) => b.name === r.default_branch || !wasMerged(r.name, b.name, b.commit.sha))
    .map((b) => b.name);
  branches.sort((a, b) => (a === r.default_branch ? -1 : b === r.default_branch ? 1 : 0));
  for (const branch of branches) {
    for (const c of ghAll(`repos/${ORG}/${r.name}/commits?sha=${encodeURIComponent(branch)}&per_page=100`)) {
      if (!seen.has(c.sha)) seen.set(c.sha, { ...c, branch: branch === r.default_branch ? null : branch });
    }
  }
  return [...seen.values()];
}

function repoActivity(repo, commits) {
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

  // The newest commits on any branch. Merge commits and commits that belong to a merged
  // pull request are skipped, since the PR shows them once it's merged.
  const recent = commits
    .filter((c) => c.parents.length === 1)
    .sort((a, b) => b.commit.author.date.localeCompare(a.commit.author.date))
    .slice(0, COMMIT_SCAN_LIMIT);
  for (const c of recent) {
    const prs = ghMaybe(`repos/${ORG}/${repo}/commits/${c.sha}/pulls`);
    if (prs?.some((p) => p.merged_at)) continue;
    items.push({ type: "commit", repo, branch: c.branch, title: c.commit.message.split("\n")[0], url: c.html_url, author: c.author?.login ?? null, date: c.commit.author.date });
  }

  return items;
}

const team = JSON.parse(readFileSync("src/data/team.json", "utf8"));
const blank = () => ({ commits: 0, additions: 0, deletions: 0 });
const members = Object.fromEntries(
  team.map(({ login }) => [login.toLowerCase(), { login, ...blank(), repos: [], month: blank() }])
);

const allRepos = ghAll(`orgs/${ORG}/repos?type=public&per_page=100`).filter((r) => !r.fork);
const projectRepos = allRepos.filter((r) => r.name !== ".github" && r.name !== `${ORG}.github.io`);
const repoMeta = {};
const since = Date.now() - MONTH;

for (const r of projectRepos) {
  repoMeta[r.name] = {
    description: r.description,
    language: r.language,
    stars: r.stargazers_count,
    pushedAt: r.pushed_at,
    url: r.html_url,
  };
}

// Every non-merge commit on every branch, with its lines minus generated files.
const commitsByRepo = {};
for (const r of allRepos) {
  commitsByRepo[r.name] = repoCommits(r);
  for (const c of commitsByRepo[r.name]) {
    if (c.parents.length > 1) continue;
    const m = members[c.author?.login?.toLowerCase()];
    if (!m) continue;
    const detail = gh(`repos/${ORG}/${r.name}/commits/${c.sha}`);
    let add = 0, del = 0;
    for (const f of detail.files ?? []) {
      if (isGenerated(f.filename)) continue;
      add += f.additions; del += f.deletions;
    }
    m.commits += 1; m.additions += add; m.deletions += del;
    if (Date.parse(c.commit.author.date) > since) {
      m.month.commits += 1; m.month.additions += add; m.month.deletions += del;
    }
    if (!m.repos.includes(r.name)) m.repos.push(r.name);
  }
}

const activity = allRepos
  .flatMap((r) => repoActivity(r.name, commitsByRepo[r.name]))
  .sort((a, b) => b.date.localeCompare(a.date))
  .slice(0, ACTIVITY_LIMIT);

const people = Object.values(members);
const stats = {
  generatedAt: new Date().toISOString(),
  totals: {
    members: people.length,
    repos: allRepos.length,
    commits: people.reduce((s, m) => s + m.commits, 0),
    lines: people.reduce((s, m) => s + m.additions + m.deletions, 0),
  },
  members: people,
  repos: repoMeta,
  activity,
};
writeFileSync("src/data/stats.json", JSON.stringify(stats, null, 2) + "\n");
console.log(`Wrote src/data/stats.json: ${stats.totals.commits} commits, ${stats.totals.lines} lines, ${activity.length} activity items.`);
