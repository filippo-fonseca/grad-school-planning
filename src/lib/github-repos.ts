export type GithubRepo = { name: string; html_url: string; description: string | null; stargazers_count: number; fork: boolean };

/** The chosen repos in their order, or the three most starred when nobody chose. Expects the most starred first. */
export function pickRepos(repos: GithubRepo[], selection: string[] | null) {
  if (!selection) return repos.filter((repo) => !repo.fork).slice(0, 3);
  // Renamed and deleted repos drop out.
  return selection.flatMap((name) => repos.find((repo) => repo.name.toLowerCase() === name.toLowerCase()) ?? []);
}
