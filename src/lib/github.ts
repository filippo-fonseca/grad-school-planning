import { z } from "zod";

const user = z.object({
  login: z.string(), name: z.string().nullable(), avatar_url: z.url(), html_url: z.url(),
  bio: z.string().nullable(), public_repos: z.number(), followers: z.number(),
});
const repo = z.object({
  name: z.string(), html_url: z.url(), description: z.string().nullable(),
  language: z.string().nullable(), stargazers_count: z.number(), fork: z.boolean(),
});

export type GithubProfile = z.infer<typeof user> & { repos: z.infer<typeof repo>[] };

/** Public GitHub details, cached for an hour. Null when GitHub can't be reached. */
export async function loadGithub(username: string): Promise<GithubProfile | null> {
  const get = async (path: string) => {
    const response = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}${path}`, {
      headers: {
        Accept: "application/vnd.github+json",
        ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
      },
      signal: AbortSignal.timeout(5_000),
      next: { revalidate: 3600 },
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
    return response.json();
  };
  try {
    const [profile, repos] = await Promise.all([get(""), get("/repos?sort=pushed&per_page=100")]);
    const top = z.array(repo).parse(repos)
      .filter((item) => !item.fork)
      // The API sorts by last push, so a stable sort keeps recent work first among ties.
      .toSorted((a, b) => b.stargazers_count - a.stargazers_count)
      .slice(0, 3);
    return { ...user.parse(profile), repos: top };
  } catch {
    return null;
  }
}
