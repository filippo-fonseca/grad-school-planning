"use client";

import { GripVertical } from "lucide-react";
import { useOptimistic, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useEditor } from "@/components/editor";
import { reorderAction, type Result } from "@/lib/actions";
import type { ItemKind } from "@/lib/schema";

type Drop = { id: string; after: boolean; sideways: boolean };
type Props<T> = {
  /** What the items are, or else how to save their order. */
  kind?: ItemKind;
  save?: (ids: string[]) => Promise<Result>;
  items: T[];
  name: (item: T) => string;
  /** Draws what goes inside each `<li>`, with the drag handle placed anywhere in it. */
  children: (item: T, handle: ReactNode) => ReactNode;
  as?: "ul" | "ol";
  className?: string;
  itemClassName?: string;
  /** Where the handle sits. By default, in the padding on the left. */
  handleClassName?: string;
};

const EDGE = 80;

/** A list that can be reordered by dragging a handle, or with the arrow keys while the handle has focus. */
export function Sortable<T extends { id: string }>({
  kind, save = (ids) => reorderAction(kind!, ids), items, name, children, as: List = "ul", className, itemClassName = "", handleClassName = "absolute top-5 left-0 h-9 w-5",
}: Props<T>) {
  const editable = Boolean(useEditor());
  const [order, setOrder] = useOptimistic<T[], string[]>(items, (current, ids) => current.toSorted((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)));
  const [, start] = useTransition();
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const rows = useRef(new Map<string, HTMLLIElement>());
  const cancel = useRef<(() => void) | null>(null);

  const move = (id: string, to: number) => {
    const ids = order.map((item) => item.id);
    const from = ids.indexOf(id);
    if (to < 0 || to >= ids.length || from === to) return;
    ids.splice(to, 0, ...ids.splice(from, 1));
    setAnnouncement(`${name(order[from])} is now ${to + 1} of ${ids.length}.`);
    start(async () => {
      setOrder(ids);
      const result = await save(ids).catch(() => ({ ok: false as const, error: "Couldn't reach the server. Try again." }));
      setError(result.ok ? "" : result.error);
    });
  };

  const onKeyDown = (event: KeyboardEvent, id: string) => {
    const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[event.key];
    if (!step || dragging) return;
    event.preventDefault();
    move(id, order.findIndex((item) => item.id === id) + step);
  };

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>, id: string) => {
    if (event.button !== 0 || cancel.current) return;
    const handle = event.currentTarget;
    const row = rows.current.get(id)!;
    const origin = { x: event.clientX, y: event.clientY + window.scrollY };
    let pointer = { x: event.clientX, y: event.clientY };
    let shift = { x: 0, y: 0 };
    let target: Drop | null = null;
    let frame = 0;
    handle.setPointerCapture(event.pointerId);
    setDragging(id);

    const update = () => {
      const boxes = order.map((item) => {
        const box = rows.current.get(item.id)!.getBoundingClientRect();
        return item.id === id ? { id, box: new DOMRect(box.x - shift.x, box.y - shift.y, box.width, box.height) } : { id: item.id, box };
      });
      // In a grid, items share a line, so the gap to drop into is beside them.
      const sideways = boxes.some(({ box }, index) => index > 0 && box.left >= boxes[index - 1].box.right);
      shift = { x: sideways ? pointer.x - origin.x : 0, y: pointer.y + window.scrollY - origin.y };
      row.style.transform = `translate(${shift.x}px, ${shift.y}px)`;

      const distance = (box: DOMRect) => Math.hypot(Math.max(box.left - pointer.x, 0, pointer.x - box.right), Math.max(box.top - pointer.y, 0, pointer.y - box.bottom));
      const nearest = boxes.reduce((best, entry) => (distance(entry.box) < distance(best.box) ? entry : best));
      const after = sideways ? pointer.x > nearest.box.x + nearest.box.width / 2 : pointer.y > nearest.box.y + nearest.box.height / 2;
      const next = nearest.id === id ? null : { id: nearest.id, after, sideways };
      if (next?.id !== target?.id || next?.after !== target?.after) setDrop(next);
      target = next;
    };
    // Dragging towards the top or bottom of the screen scrolls the page along.
    const grabbedAt = event.clientY;
    const scroll = () => {
      const up = pointer.y < grabbedAt && pointer.y < EDGE;
      const down = pointer.y > grabbedAt && pointer.y > window.innerHeight - EDGE;
      const speed = up ? pointer.y - EDGE : down ? pointer.y - window.innerHeight + EDGE : 0;
      if (speed) {
        window.scrollBy({ top: speed / 5, behavior: "instant" });
        update();
      }
      frame = requestAnimationFrame(scroll);
    };
    const onMove = (moved: globalThis.PointerEvent) => {
      pointer = { x: moved.clientX, y: moved.clientY };
      update();
    };
    const onKey = (pressed: globalThis.KeyboardEvent) => {
      if (pressed.key === "Escape") finish(false);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const finish = (save: boolean) => {
      cancelAnimationFrame(frame);
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("lostpointercapture", onCancel);
      window.removeEventListener("keydown", onKey);
      row.style.transform = "";
      cancel.current = null;
      setDragging(null);
      setDrop(null);
      if (!save || !target) return;
      const rest = order.filter((item) => item.id !== id);
      move(id, rest.findIndex((item) => item.id === target!.id) + Number(target.after));
    };
    cancel.current = onCancel;
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("lostpointercapture", onCancel);
    window.addEventListener("keydown", onKey);
    frame = requestAnimationFrame(scroll);
  };

  const line = ({ after, sideways }: Drop) => sideways
    ? `inset-y-0 w-0.5 ${after ? "-right-2" : "-left-2"}`
    : `inset-x-0 h-0.5 ${after ? "-bottom-px" : "-top-px"}`;

  return (
    <>
      <List className={className}>
        {order.map((item) => (
          <li key={item.id} ref={(row) => { if (row) rows.current.set(item.id, row); else rows.current.delete(item.id); }}
            className={`relative ${itemClassName} ${dragging === item.id ? "z-10 opacity-60" : ""}`}>
            {children(item, editable && order.length > 1 && (
              <button type="button" aria-label={`Move ${name(item)}`} title="Drag to move, or use the arrow keys"
                onPointerDown={(event) => onPointerDown(event, item.id)} onKeyDown={(event) => onKeyDown(event, item.id)}
                className={`grid shrink-0 cursor-grab touch-none place-items-center rounded text-muted opacity-60 select-none hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing ${handleClassName}`}>
                <GripVertical className="size-4" />
              </button>
            ))}
            {drop?.id === item.id && <span aria-hidden data-drop className={`absolute z-20 rounded-full bg-accent ${line(drop)}`} />}
          </li>
        ))}
      </List>
      <p role="status" className="sr-only">{announcement}</p>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </>
  );
}
