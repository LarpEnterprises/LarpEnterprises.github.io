// Friendly names for repos whose GitHub names aren't meant for people.
const names: Record<string, string> = {
  "LarpEnterprises.github.io": "website",
  ".github": "org profile",
};
export const repoName = (repo: string) => names[repo] ?? repo;
