"use client";

import { ZoomIn } from "lucide-react";
import { useEffect, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent } from "react";
import { FileInput } from "@/components/form-inputs";
import { saveProfileAction } from "@/lib/actions";
import type { Frame, Profile } from "@/lib/schema";

const CENTERED: Frame = { x: 50, y: 50, zoom: 1 };
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Fills its box with an uploaded image, shifted and zoomed as the owner chose. */
export function FramedImage({ path, frame, alt }: { path: string; frame: Frame | null; alt: string }) {
  const { x, y, zoom } = frame ?? CENTERED;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- private file behind a redirect
    <img src={`/api/files/${path}`} alt={alt} draggable={false} className="size-full object-cover"
      style={{ objectPosition: `${x}% ${y}%`, transformOrigin: `${x}% ${y}%`, transform: `scale(${zoom})` }} />
  );
}

const KINDS = {
  avatar: { title: "Profile photo", box: "mx-auto size-56 rounded-full", path: "avatar_path", frame: "avatar_frame" },
  banner: { title: "Banner image", box: "h-28 w-full rounded-xl sm:h-32", path: "banner_path", frame: "banner_frame" },
} as const;

/** Uploads the photo or banner, and lets the owner drag and zoom it into place. */
export function ImageDialog({ kind, profile, close }: { kind: keyof typeof KINDS; profile: Profile; close: () => void }) {
  const { title, box, ...keys } = KINDS[kind];
  const dialog = useRef<HTMLDialogElement>(null);
  const last = useRef({ x: 0, y: 0 });
  const [path, setPath] = useState(profile[keys.path]);
  const [frame, setFrame] = useState(profile[keys.frame] ?? CENTERED);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [pending, start] = useTransition();

  useEffect(() => dialog.current?.showModal(), []);

  const save = () =>
    start(async () => {
      const result = await saveProfileAction({ [keys.path]: path, [keys.frame]: path ? frame : null })
        .catch(() => ({ ok: false as const, error: "Couldn't reach the server. Try again." }));
      if (result.ok) close();
      else setError(result.error);
    });

  /** Moves the image by some pixels. */
  const shift = (area: HTMLElement, dx: number, dy: number) => {
    const image = area.querySelector("img");
    if (!image?.naturalWidth) return;
    const { clientWidth: width, clientHeight: height } = area;
    const cover = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    setFrame((current) => {
      // How much of the image is hidden on each axis. With nothing hidden there is nowhere to go.
      const hidden = (natural: number, visible: number) => natural * cover * current.zoom - visible;
      const slide = (value: number, by: number, spare: number) => (spare < 1 ? value : clamp(value - (by / spare) * 100, 0, 100));
      return { ...current, x: slide(current.x, dx, hidden(image.naturalWidth, width)), y: slide(current.y, dy, hidden(image.naturalHeight, height)) };
    });
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    last.current = { x: event.clientX, y: event.clientY };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    shift(event.currentTarget, event.clientX - last.current.x, event.clientY - last.current.y);
    last.current = { x: event.clientX, y: event.clientY };
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[event.key];
    if (!step) return;
    event.preventDefault();
    shift(event.currentTarget, step[0], step[1]);
  };

  return (
    <dialog ref={dialog} aria-labelledby="image-title" onClose={close} className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-2xl border border-line bg-surface p-5 text-ink shadow-2xl backdrop:bg-black/40">
      <h2 id="image-title" className="text-xl font-semibold">{title}</h2>
      {path && (
        <>
          <div role="group" tabIndex={0} aria-label="Drag to reposition, or use the arrow keys"
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onKeyDown={onKeyDown}
            className={`mt-4 cursor-grab touch-none overflow-hidden bg-sunken select-none active:cursor-grabbing ${box}`}>
            <FramedImage path={path} frame={frame} alt="" />
          </div>
          <label className="mx-auto mt-4 flex max-w-64 items-center gap-3 text-sm text-muted">
            <ZoomIn className="size-4 shrink-0" aria-hidden /><span className="sr-only">Zoom</span>
            <input type="range" min={1} max={4} step={0.01} value={frame.zoom} onChange={(event) => setFrame({ ...frame, zoom: event.target.valueAsNumber })} className="w-full accent-accent" />
          </label>
          <p className="mt-1 text-center text-sm text-muted">Drag to reposition</p>
        </>
      )}
      <div className="mt-5">
        <FileInput id={`${kind}-file`} kind="image" preview={false} value={path} onBusy={setUploading} onChange={(next) => { setPath(next); setFrame(CENTERED); }} />
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn" onClick={close}>Cancel</button>
        <button type="button" className="btn btn-primary" disabled={pending || uploading} onClick={save}>{pending ? "Saving" : "Save"}</button>
      </div>
    </dialog>
  );
}
