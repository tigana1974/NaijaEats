import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Camera, Check, ChevronDown, FileText, Image, Loader2, Play } from "@/components/icons";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import {
  finishPick,
  isVideoFile,
  loadRecentMedia,
  openNativeChooser,
  rememberMedia,
  toMediaItem,
  usePickRequest,
  type MediaItem,
  type PickOptions,
} from "@/lib/mediaPicker";

const MAX_AT_ONCE = 10;
type Filter = "recent" | "image" | "video";

/** Mounted once in the root; opened from anywhere with `pickMedia()`. */
export function GalleryDrawerHost() {
  const request = usePickRequest();
  // Hold the last request while the drawer slides away.
  const last = useRef<PickOptions | null>(null);
  if (request) last.current = request.options;
  const sheetRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; at: number } | null>(null);

  const onDown = (event: PointerEvent<HTMLElement>) => {
    drag.current = { y: event.clientY, at: event.timeStamp };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onMove = (event: PointerEvent<HTMLElement>) => {
    if (!drag.current || !sheetRef.current) return;
    const dy = Math.max(0, event.clientY - drag.current.y);
    sheetRef.current.style.transform = `translateY(${dy}px)`;
  };
  const onUp = (event: PointerEvent<HTMLElement>) => {
    const start = drag.current;
    drag.current = null;
    if (!start || !sheetRef.current) return;
    const dy = event.clientY - start.y;
    const speed = dy / Math.max(1, event.timeStamp - start.at);
    if (dy > 120 || (dy > 24 && speed > 0.5)) finishPick([]);
    else sheetRef.current.style.transform = "";
  };

  return (
    <Sheet open={Boolean(request)} onOpenChange={(open) => !open && finishPick([])}>
      <SheetContent
        ref={sheetRef}
        side="bottom"
        hideClose
        onOpenAutoFocus={(event) => event.preventDefault()}
        className="flex h-[88svh] flex-col gap-0 rounded-t-[1.75rem] p-0"
      >
        <div
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          className="grid h-8 shrink-0 cursor-grab touch-none place-items-center"
        >
          <span className="h-1.5 w-11 rounded-full bg-foreground/20" />
        </div>
        {last.current && <Gallery options={last.current} />}
      </SheetContent>
    </Sheet>
  );
}

function Gallery({ options }: { options: PickOptions }) {
  const { kinds, multiple, documents, remember = true } = options;
  const [items, setItems] = useState<MediaItem[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [filter, setFilter] = useState<Filter>("recent");
  const [busy, setBusy] = useState(false);
  const withVideo = kinds.includes("video");
  const noun = withVideo ? "photos and videos" : "photos";

  useEffect(() => {
    if (!remember) return;
    let live = true;
    void loadRecentMedia().then((recent) => {
      if (!live) return;
      setItems((now) => [...now, ...recent.filter((r) => !now.some((n) => n.id === r.id))]);
    });
    return () => {
      live = false;
    };
  }, [remember]);

  const visible = items.filter((item) => {
    const kind = isVideoFile(item.file) ? "video" : "image";
    return kinds.includes(kind) && (filter === "recent" || filter === kind);
  });

  const toggle = (id: string) =>
    setChosen((now) => {
      if (now.includes(id)) return now.filter((other) => other !== id);
      return multiple ? [...now, id].slice(-MAX_AT_ONCE) : [id];
    });

  const add = async (picking: Promise<File[]>) => {
    const files = (await picking).slice(0, MAX_AT_ONCE);
    if (files.length === 0) return;
    setBusy(true);
    const fresh = await Promise.all(files.map(toMediaItem));
    const ids = fresh.map((item) => item.id);
    setItems((now) => [...fresh, ...now.filter((item) => !ids.includes(item.id))]);
    setChosen((now) =>
      multiple
        ? [...now.filter((id) => !ids.includes(id)), ...ids].slice(-MAX_AT_ONCE)
        : ids.slice(0, 1),
    );
    setFilter("recent");
    setBusy(false);
    if (remember) void rememberMedia(fresh);
  };

  const confirm = () =>
    finishPick(
      chosen.flatMap((id) => {
        const item = items.find((candidate) => candidate.id === id);
        return item ? [item.file] : [];
      }),
    );

  return (
    <>
      <SheetTitle className="sr-only">Choose {noun}</SheetTitle>
      <SheetDescription className="sr-only">
        Take a picture, open your phone's gallery or reuse something you chose before.
      </SheetDescription>

      <div className="relative mx-4 shrink-0">
        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value as Filter)}
          aria-label="Show"
          className="h-14 w-full appearance-none rounded-2xl bg-card px-5 pr-12 text-base font-semibold text-foreground shadow-card outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-clay)]"
        >
          <option value="recent">Recent</option>
          <option value="image">Photos</option>
          {withVideo && <option value="video">Videos</option>}
        </select>
        <ChevronDown className="pointer-events-none absolute right-5 top-1/2 h-5 w-5 -translate-y-1/2" />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 pt-4">
        <div className="grid grid-cols-3 gap-2.5">
          <Tile
            icon={<Camera className="h-7 w-7" />}
            label="Camera"
            onClick={() => void add(openNativeChooser("image/*", { camera: true }))}
          />
          {withVideo && (
            <Tile
              icon={<Play className="h-7 w-7" />}
              label="Record"
              onClick={() => void add(openNativeChooser("video/*", { camera: true }))}
            />
          )}
          <Tile
            icon={<Image className="h-7 w-7" />}
            label="Gallery"
            onClick={() =>
              void add(openNativeChooser(kinds.map((k) => `${k}/*`).join(","), { multiple }))
            }
          />
          {documents && (
            <Tile
              icon={<FileText className="h-7 w-7" />}
              label="Files"
              onClick={() =>
                void openNativeChooser(documents, { multiple }).then(
                  (files) => files.length > 0 && finishPick(files),
                )
              }
            />
          )}
          {busy && (
            <div className="grid aspect-square place-items-center rounded-2xl bg-muted">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          )}
          {visible.map((item) => (
            <Thumb
              key={item.id}
              item={item}
              order={chosen.indexOf(item.id)}
              numbered={Boolean(multiple)}
              onClick={() => toggle(item.id)}
            />
          ))}
        </div>
        {visible.length === 0 && !busy && (
          <p className="mx-auto mt-8 max-w-[17rem] text-center text-sm leading-6 text-muted-foreground">
            {remember
              ? `Tap Gallery to open your phone's ${noun}. The ones you choose stay here for next time.`
              : `Tap Gallery to open your phone's ${noun}. Nothing you choose here is kept.`}
          </p>
        )}
      </div>

      {chosen.length > 0 && (
        <div className="shrink-0 bg-background px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3 shadow-float">
          <button
            type="button"
            onClick={confirm}
            className="h-14 w-full rounded-full bg-[var(--brand-clay)] text-base font-bold text-white"
          >
            {multiple
              ? `Send ${chosen.length} ${chosen.length === 1 ? "item" : "items"}`
              : "Use this photo"}
          </button>
        </div>
      )}
    </>
  );
}

function Tile({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex aspect-square flex-col items-center justify-center gap-2 rounded-2xl bg-muted text-foreground transition-colors active:bg-foreground/15"
    >
      {icon}
      <span className="text-sm font-semibold">{label}</span>
    </button>
  );
}

function Thumb({
  item,
  order,
  numbered,
  onClick,
}: {
  item: MediaItem;
  order: number;
  numbered: boolean;
  onClick: () => void;
}) {
  const video = isVideoFile(item.file);
  const picked = order >= 0;
  const [src, setSrc] = useState<string>();
  // Without a thumbnail, let the browser try the picture itself.
  const picture = useMemo(() => item.thumb ?? (video ? null : item.file), [item, video]);

  useEffect(() => {
    if (!picture) return;
    const url = URL.createObjectURL(picture);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [picture]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={picked}
      aria-label={`${video ? "Video" : "Photo"} ${item.file.name}`}
      className="relative aspect-square overflow-hidden rounded-2xl bg-muted"
    >
      {src && (
        <img
          src={src}
          alt=""
          className={`h-full w-full object-cover transition-transform duration-200 ease-out ${picked ? "scale-90 rounded-xl" : ""}`}
        />
      )}
      {video && (
        <span className="absolute bottom-2 left-2 grid h-7 w-7 place-items-center rounded-full bg-black/65 text-white">
          <Play className="h-3.5 w-3.5" />
        </span>
      )}
      {picked && (
        <span className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-[var(--brand-clay)] text-xs font-bold text-white shadow-md">
          {numbered ? order + 1 : <Check className="h-4 w-4" />}
        </span>
      )}
    </button>
  );
}
