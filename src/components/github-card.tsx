import { GithubMark } from "@/components/brand";
import { GithubRepos } from "@/components/github-repos";
import { loadGithub, type GithubProfile } from "@/lib/github";

/** Renders nothing when GitHub is unreachable: the plain link is still on the page. */
export async function GithubCard({ username, selection }: { username: string; selection: string[] | null }) {
  const profile = await loadGithub(username);
  return profile && <GithubView profile={profile} selection={selection} />;
}

export function GithubView({ profile, selection }: { profile: GithubProfile; selection: string[] | null }) {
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
      <GithubRepos repos={profile.repos} selection={selection} />
    </section>
  );
}
