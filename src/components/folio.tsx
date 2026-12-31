"use client";

import { ArrowUpRight, Camera, Download, Globe, GraduationCap, Mail, MapPin, Pencil } from "lucide-react";
import { useState, type ReactNode } from "react";
import { AccentPicker } from "@/components/accent-picker";
import { Activities, Papers, PdfFrame, Schools, Updates } from "@/components/accolades";
import { Contours, GithubMark, LinkedinMark } from "@/components/brand";
import { EditorProvider, useEditor } from "@/components/editor";
import { FramedImage, ImageDialog } from "@/components/framed-image";
import { Planning } from "@/components/planning";
import { Paragraphs, Section } from "@/components/section";
import { SiteIcon, initials, schoolMark } from "@/components/site-icon";
import { accentProps } from "@/lib/accent";
import type { Education, Folio, Profile } from "@/lib/schema";
import { domainOf } from "@/lib/venues";

/**
 * The whole page. `editable` turns on the pencils and add buttons;
 * `showPlanning` adds the private half below the profile.
 */
export function FolioPage({ folio, seed, editable, showPlanning, github }: {
  folio: Folio; seed: string; editable: boolean; showPlanning: boolean; github?: ReactNode;
}) {
  const { profile } = folio;
  const [picked, setPicked] = useState<string | null>(null);
  const [image, setImage] = useState<"avatar" | "banner" | null>(null);
  const accent = picked ?? profile.accent;
  return (
    <EditorProvider enabled={editable}>
      <div {...accentProps(accent)} className="mx-auto max-w-6xl px-4 pt-4 pb-24 sm:px-6">
        <Header profile={profile} school={folio.education[0]} seed={seed} editPhoto={() => setImage("avatar")}
          picker={editable && <AccentPicker accent={accent} onChange={setPicked} onBanner={() => setImage("banner")} />} />
        {image && <ImageDialog kind={image} profile={profile} close={() => setImage(null)} />}
        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_18.5rem]">
          <div className="grid content-start gap-10">
            <About profile={profile} />
            <Schools education={folio.education} />
            <Papers papers={folio.publications} owner={profile.name} />
            <Activities activities={folio.activities} />
            <Updates updates={folio.updates} />
            {profile.resume_path && (
              <Section id="resume" title="Resume" action={<a className="btn" href={`/api/files/${profile.resume_path}?download`}><Download className="size-4" />Download</a>}>
                <PdfFrame path={profile.resume_path} title="Resume" />
              </Section>
            )}
          </div>
          {/* The top margin lines the first card up with the one beside it, below its heading. */}
          <aside className="grid content-start gap-4 max-lg:row-start-1 lg:sticky lg:mt-12 lg:top-20 lg:self-start">
            <Links profile={profile} />
            {github}
            <Contents folio={folio} showPlanning={showPlanning} />
          </aside>
        </div>
        {showPlanning && <Planning labs={folio.labs} programs={folio.programs} recommenders={folio.recommenders} />}
      </div>
    </EditorProvider>
  );
}

function Header({ profile, school, seed, picker, editPhoto }: { profile: Profile; school?: Education; seed: string; picker: ReactNode; editPhoto: () => void }) {
  const open = useEditor();
  const facts = [
    { icon: MapPin, text: profile.location },
    { icon: GraduationCap, text: profile.target_term && `Starting grad school ${profile.target_term}` },
  ].filter((fact) => fact.text);

  return (
    <header className="card relative">
      <div className="h-32 overflow-hidden rounded-t-[calc(1rem-1px)] bg-accent text-on-accent sm:h-44">
        {profile.banner_path ? <FramedImage path={profile.banner_path} frame={profile.banner_frame} alt="" /> : <Contours seed={seed} className="size-full" />}
      </div>
      {picker}
      <div className="px-5 pb-6 text-center">
        {open && (
          <button type="button" className="btn absolute top-35 right-3 max-sm:px-2.5 sm:top-47" onClick={() => open("profile", profile)}>
            <Pencil className="size-4" /><span className="max-sm:sr-only">Edit profile</span>
          </button>
        )}
        <div className="relative mx-auto -mt-12 grid size-24 place-items-center overflow-hidden rounded-full bg-surface font-display text-3xl font-semibold text-accent ring-4 ring-surface sm:-mt-14 sm:size-28">
          {profile.avatar_path
            ? <FramedImage path={profile.avatar_path} frame={profile.avatar_frame} alt={profile.name} />
            : <span aria-hidden className="grid size-full place-items-center bg-accent/12">{initials(profile.name || "You").slice(0, 2)}</span>}
          {open && (
            <button type="button" onClick={editPhoto} aria-label="Change or reposition your photo" title="Change or reposition your photo"
              className="absolute inset-0 grid place-items-center rounded-full bg-black/45 text-white opacity-0 transition-opacity hover:opacity-100 focus-visible:opacity-100">
              <Camera className="size-6" />
            </button>
          )}
        </div>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight wrap-anywhere sm:text-4xl">{profile.name || "Your name"}</h1>
        {(profile.headline || open) && <p className={`mt-1 text-lg text-pretty ${profile.headline ? "" : "text-muted"}`}>{profile.headline || "Add a headline: what are you working on?"}</p>}
        {(school || facts.length > 0) && (
          <ul className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-sm text-muted">
            {school && (
              <li className="flex items-center gap-1.5">
                <SiteIcon path={school.logo_path} domain={domainOf(school.url)} school={school.school} fallback={schoolMark} className="size-5" />
                <span>{[school.school, school.degree].filter(Boolean).join(", ")}</span>
              </li>
            )}
            {facts.map(({ icon: Icon, text }) => <li key={text} className="flex items-center gap-1.5"><Icon className="size-4 shrink-0" aria-hidden /><span>{text}</span></li>)}
          </ul>
        )}
      </div>
    </header>
  );
}

function About({ profile }: { profile: Profile }) {
  const open = useEditor();
  const isEmpty = !profile.bio && !profile.about && !profile.interests.length;
  if (isEmpty && !open) return null;
  return (
    <Section id="about" title="About">
      {isEmpty ? (
        <button type="button" onClick={() => open?.("profile", profile)} className="w-full rounded-2xl border border-dashed border-line px-5 py-8 text-center text-muted hover:border-accent">
          Introduce yourself: a short bio, your research interests, and the longer story behind them.
        </button>
      ) : (
        <div className="card p-5">
          {profile.bio && <Paragraphs text={profile.bio} className="max-w-prose text-lg" />}
          {profile.interests.length > 0 && (
            <ul aria-label="Research interests" className="mt-4 flex flex-wrap gap-2 first:mt-0">
              {profile.interests.map((interest) => <li key={interest} className="pill pill-accent px-3 py-1 text-sm">{interest}</li>)}
            </ul>
          )}
          {profile.about && <Paragraphs text={profile.about} className="mt-5 max-w-prose leading-relaxed first:mt-0" />}
        </div>
      )}
    </Section>
  );
}

function Links({ profile }: { profile: Profile }) {
  const open = useEditor();
  const mark = (text: string) => <span aria-hidden className="grid size-4 place-items-center text-[0.6875rem] font-bold">{text}</span>;
  const links = [
    { name: "LinkedIn", url: profile.linkedin_url, icon: <LinkedinMark /> },
    { name: "GitHub", url: profile.github_username && `https://github.com/${profile.github_username}`, icon: <GithubMark /> },
    { name: "Google Scholar", url: profile.scholar_url, icon: <GraduationCap className="size-4" /> },
    { name: "ORCID", url: profile.orcid && `https://orcid.org/${profile.orcid}`, icon: mark("iD") },
    { name: "Website", url: profile.website_url, icon: <Globe className="size-4" /> },
  ].filter((link) => link.url);

  if (!links.length && !profile.emails.length && !open) return null;
  return (
    <nav aria-label="Links" className="card p-2">
      {links.map(({ name, url, icon }) => (
        <a key={name} href={url!} target="_blank" rel="noreferrer" className="group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[0.9375rem] font-medium hover:bg-sunken">
          {icon}{name}<ArrowUpRight className="ml-auto size-4 text-muted" aria-hidden />
        </a>
      ))}
      {profile.emails.map((email) => (
        <a key={email} href={`mailto:${email}`} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-[0.9375rem] font-medium hover:bg-sunken">
          <Mail className="size-4 shrink-0" aria-hidden /><span className="truncate" title={email}>{email}</span>
        </a>
      ))}
      {!links.length && <button type="button" onClick={() => open?.("profile", profile)} className="w-full rounded-lg px-3 py-2.5 text-left text-[0.9375rem] text-muted hover:bg-sunken">Add LinkedIn, GitHub and your resume</button>}
    </nav>
  );
}

/** Jump links with a count of what each section holds. */
function Contents({ folio, showPlanning }: { folio: Folio; showPlanning: boolean }) {
  const editable = Boolean(useEditor());
  const count = (id: string, name: string, total: number) => ({ id, name, total, show: total > 0 || editable });
  const groups = [
    [
      count("education", "Education", folio.education.length),
      count("papers", "Papers", folio.publications.length),
      count("activities", "Experience and activities", folio.activities.length),
      count("updates", "Updates", folio.updates.length),
    ],
    showPlanning ? [
      count("labs", "Target labs", folio.labs.length),
      count("letters", "Recommendation letters", folio.recommenders.length),
    ] : [],
  ].map((group) => group.filter((entry) => entry.show)).filter((group) => group.length);

  if (!groups.length) return null;
  return (
    <nav aria-label="On this page" className="card divide-y divide-line px-2 max-lg:hidden">
      {groups.map((group) => (
        <ul key={group[0].id} className="py-2">
          {group.map(({ id, name, total }) => (
            <li key={id}><a href={`#${id}`} className="flex justify-between gap-3 rounded-lg px-3 py-1.5 text-[0.9375rem] hover:bg-sunken">{name}<span className="text-muted tabular-nums">{total}</span></a></li>
          ))}
        </ul>
      ))}
    </nav>
  );
}
