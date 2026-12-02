# LarpEnterprises.github.io

This repo will hold the LarpEnterprises website, served at **https://larpenterprises.github.io**.

> **Status:** planning. There's no site yet, only the list of what should go on it.

## What goes on the site

### Must have

- [ ] **Team members.** One card per org member with:
  - avatar, name, GitHub link
  - **contribution count** (commits across all org repos)
  - **lines of code** (lines added and removed across all org repos)
  - the repos they've worked on
- [ ] **Projects.** Every public org repo with:
  - name, description, status (planning / alpha / stable)
  - language, stars, last updated
  - links to the repo, latest release, docs and **the project's own website** (also hosted here)
- [ ] **Home page.** One line on who we are and what we build, plus featured projects.

### Nice to have

- [ ] **Org-wide stats.** Total commits, lines of code, repos, releases and contributors, with a commit activity graph.
- [ ] **Latest releases.** A feed of recent releases from every repo.
- [ ] **Recent activity.** Recently merged PRs and opened issues.
- [ ] **Roadmap.** What each project is working on next (pulled from GitHub milestones or project boards).
- [ ] **Leaderboard.** Top contributors this month and all time.
- [ ] **Downloads page.** Direct links to the latest builds (for example Rufix `.exe` / winget).
- [ ] **Contributing guide.** How to get involved, good first issues across all repos.
- [ ] **Blog / devlog.** Short posts about releases and progress (Markdown files in this repo).
- [ ] **Contact / socials.** Discord, email, etc.
- [ ] **Dark mode.**

## Project websites

Each project gets its own site, but **every site lives in this repo**. That keeps the project repos free of website files.

| Site | URL | Source in this repo |
|---|---|---|
| Org hub | `larpenterprises.github.io` | `/` (home page) |
| Rufix | `larpenterprises.github.io/rufix` | `projects/rufix/` |
| Future project X | `larpenterprises.github.io/x` | `projects/x/` |

- **Adding a project site:** create `projects/<name>/` here. Nothing changes in the project's own repo.
- **What a project site should have:** what it does, screenshots, a download button, docs/how-to, changelog, and that project's contributors and stats.
- **Shared look:** one theme and layout for every page, because it's all one site. Each project site links back to the hub.
- **Live data:** the scheduled Action can pull each project's latest release, README or `CHANGELOG.md` through the API. Project pages stay current without copying files by hand.
- **Don't turn on GitHub Pages in project repos.** A project repo's own Pages site would take over `larpenterprises.github.io/<repo-name>` and hide the page from this repo.
- **Custom domains (optional, later):** a single repo can only have one custom domain. Something like `rufix.app` would need a tiny redirect repo, or a host other than GitHub Pages.

## How the stats will work (plan)

The site doesn't need a server. A scheduled GitHub Action (for example daily) will:

1. List the org's members and public repos through the GitHub API.
2. Pull per-person commit and line counts from `GET /repos/{owner}/{repo}/stats/contributors`.
3. Write the results to a JSON file (for example `data/stats.json`).
4. Rebuild and deploy the site with GitHub Pages.

Notes:
- The GitHub stats endpoints count the default branch only. They exclude merge commits and can take a moment to compute the first time they're called.
- Line counts come from additions and deletions. Lock files and vendored or generated code will inflate them, so we may want to exclude some paths later.

## Tech (not decided)

Options: plain HTML/JS reading the JSON file, Astro, or Jekyll (GitHub Pages' built-in).
