import type { ReactNode } from "react";

export function Section({ id, title, action, children }: { id: string; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`}>
      <div className="mb-3 flex min-h-9 items-center justify-between gap-3">
        <h2 id={`${id}-title`} className="text-xl font-semibold tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="rounded-2xl border border-dashed border-line px-5 py-8 text-center text-pretty text-muted">{children}</p>
);

export const Tags = ({ tags }: { tags: string[] }) =>
  tags.length > 0 && (
    <ul className="flex flex-wrap gap-1.5">{tags.map((tag) => <li key={tag} className="pill">{tag}</li>)}</ul>
  );

export const Paragraphs = ({ text, className = "" }: { text: string; className?: string }) => (
  <div className={`grid gap-3 text-pretty wrap-anywhere ${className}`}>
    {text.split(/\n\s*\n/).map((paragraph, index) => <p key={index} className="whitespace-pre-line">{paragraph}</p>)}
  </div>
);
