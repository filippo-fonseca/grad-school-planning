"use client";

import { ListChecks, Star } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";
import { useEditor } from "@/components/editor";
import { Sortable } from "@/components/sortable";
import { saveProfileAction } from "@/lib/actions";
import { pickRepos, type GithubRepo } from "@/lib/github-repos";

/** The repos on the GitHub card. `selection` is null until the owner picks some. */
export function GithubRepos({ repos, selection }: { repos: GithubRepo[]; selection: string[] | null }) {
  const editable = Boolean(useEditor());
  const [chosen, setChosen] = useOptimistic(selection);
  const [choosing, setChoosing] = useState(false);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [, start] = useTransition();
  const shown = pickRepos(repos, chosen);
  const names = shown.map((repo) => repo.name);

  const save = (next: string[] | null) => {
    setChosen(next);
    return saveProfileAction({ github_repos: next });
  };
  const choose = (next: string[] | null) =>
    start(async () => {
      const result = await save(next).catch(() => ({ ok: false as const, error: "Couldn't reach the server. Try again." }));
      setError(result.ok ? "" : result.error);
    });

  if (!repos.length || (!shown.length && !editable)) return null;
  return (
    <div className="mt-3 border-t border-line pt-3">
      {shown.length > 0 && (
        <Sortable items={shown.map((repo) => ({ ...repo, id: repo.name }))} name={(repo) => repo.name} save={save} className="grid gap-3" itemClassName="text-sm" handleClassName="absolute -top-0.5 -left-5 h-6 w-5">
          {(repo, handle) => (
            <>
              {handle}
              <div className="flex items-baseline justify-between gap-2">
                <a href={repo.html_url} target="_blank" rel="noreferrer" className="truncate font-medium hover:text-accent hover:underline hover:underline-offset-4">{repo.name}</a>
                {repo.stargazers_count > 0 && <span className="flex shrink-0 items-center gap-1 text-muted"><Star className="size-3.5" aria-label="Stars" />{repo.stargazers_count}</span>}
              </div>
              {repo.description && <p className="line-clamp-2 wrap-anywhere text-muted">{repo.description}</p>}
            </>
          )}
        </Sortable>
      )}
      {editable && (
        <>
          <button type="button" aria-expanded={choosing} onClick={() => setChoosing(!choosing)} className={`btn w-full justify-center ${shown.length ? "mt-3" : ""}`}>
            <ListChecks className="size-4" />{choosing ? "Done" : "Choose repos"}
          </button>
          {choosing && (
            <fieldset className="mt-3 min-w-0 text-sm">
              <legend className="sr-only">Repos on your page</legend>
              <div className="mb-2 flex gap-2">
                <button type="button" aria-pressed={chosen === null} title="Your three most starred repos" onClick={() => choose(null)} className={`pill min-h-8 px-3 ${chosen === null ? "pill-accent" : ""}`}>Most starred</button>
                <button type="button" aria-pressed={chosen?.length === 0} onClick={() => choose([])} className={`pill min-h-8 px-3 ${chosen?.length === 0 ? "pill-accent" : ""}`}>None</button>
              </div>
              {repos.length > 8 && <input aria-label="Find a repo" placeholder="Find a repo" value={filter} onChange={(event) => setFilter(event.target.value)} className="field mb-2" />}
              <ul className="max-h-64 overflow-y-auto">
                {repos.filter((repo) => repo.name.toLowerCase().includes(filter.trim().toLowerCase())).map(({ name }) => (
                  <li key={name}>
                    <label className="flex items-center gap-2.5 py-1">
                      <input type="checkbox" className="size-4 shrink-0 accent-accent" checked={names.includes(name)}
                        onChange={(event) => choose(event.target.checked ? [...names, name] : names.filter((entry) => entry !== name))} />
                      <span className="min-w-0 wrap-anywhere">{name}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}
          {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
        </>
      )}
    </div>
  );
}
