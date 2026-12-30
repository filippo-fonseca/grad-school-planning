import { Star } from "lucide-react";
import { GithubMark } from "@/components/brand";
import { loadGithub, type GithubProfile } from "@/lib/github";

/** Renders nothing when GitHub is unreachable: the plain link is still on the page. */
export async function GithubCard({ username }: { username: string }) {
  const profile = await loadGithub(username);
  return profile && <GithubView profile={profile} />;
}

export function GithubView({ profile }: { profile: GithubProfile }) {
  return (
    <section aria-label="GitHub" className="card p-5">
      <a href={profile.html_url} target="_blank" rel="noreferrer" className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- already sized by GitHub */}
        <img src={`${profile.avatar_url}${profile.avatar_url.includes("?") ? "&" : "?"}s=80`} alt="" className="size-10 rounded-full bg-sunken" />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{profile.name ?? profile.login}</span>
          <span className="flex items-center gap-1 text-sm text-muted"><GithubMark className="size-3.5" />{profile.login}</span>
        </span>
      </a>
      <p className="mt-3 text-sm text-muted">{profile.public_repos} public {profile.public_repos === 1 ? "repo" : "repos"}, {profile.followers} {profile.followers === 1 ? "follower" : "followers"}</p>
      {profile.repos.length > 0 && (
        <ul className="mt-3 grid gap-3 border-t border-line pt-3">
          {profile.repos.map((repo) => (
            <li key={repo.name} className="text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <a href={repo.html_url} target="_blank" rel="noreferrer" className="truncate font-medium hover:text-accent hover:underline hover:underline-offset-4">{repo.name}</a>
                {repo.stargazers_count > 0 && <span className="flex shrink-0 items-center gap-1 text-muted"><Star className="size-3.5" aria-label="Stars" />{repo.stargazers_count}</span>}
              </div>
              {repo.description && <p className="line-clamp-2 text-muted">{repo.description}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
