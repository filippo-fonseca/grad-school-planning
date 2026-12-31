"use client";

import { useOptimistic, useState, useTransition } from "react";
import { OptionPill, SelectInput } from "@/components/dropdown";
import { useEditor } from "@/components/editor";
import { saveItemAction } from "@/lib/actions";
import type { ItemKind } from "@/lib/schema";

/** A status that can be changed right on the page. */
export function StatusSelect<T extends string>({ kind, id, name, status, options }: { kind: ItemKind; id: string; name: string; status: T; options: readonly T[] }) {
  const editable = Boolean(useEditor());
  const [shown, show] = useOptimistic(status);
  const [failed, setFailed] = useState(false);
  const [, start] = useTransition();
  if (!editable) return <OptionPill value={status} />;
  return (
    <span className="inline-flex items-center gap-2">
      <SelectInput name={`Status of ${name}`} options={options} value={shown} className="rounded-md hover:bg-sunken"
        onChange={(next) => start(async () => {
          show(next);
          const result = await saveItemAction(kind, id, { status: next }).catch(() => ({ ok: false }));
          setFailed(!result.ok);
        })} />
      {failed && <span role="alert" className="text-sm text-danger">Not saved</span>}
    </span>
  );
}
