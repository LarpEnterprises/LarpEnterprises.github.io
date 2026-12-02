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
  - links to the repo, latest release and docs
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
