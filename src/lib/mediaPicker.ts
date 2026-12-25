import { useSyncExternalStore } from "react";
import { isDesktopViewport } from "@/hooks/useCartDrawer";

export type PickOptions = {
  /** What the person may choose. */
  kinds: ("image" | "video")[];
  multiple?: boolean;
  /** Also offer documents, e.g. "application/pdf". */
  documents?: string;
  /** Off for private paperwork: nothing is kept for next time. */
  remember?: boolean;
};

type Request = { options: PickOptions; resolve: (files: File[]) => void };

let request: Request | null = null;
const listeners = new Set<() => void>();
const publish = (next: Request | null) => {
  request = next;
  listeners.forEach((listener) => listener());
};

/** Opens the device's own chooser. Must run straight from a tap or click. */
export function openNativeChooser(
  accept: string,
  options: { multiple?: boolean; camera?: boolean },
) {
  return new Promise<File[]>((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.multiple = Boolean(options.multiple);
    if (options.camera) input.setAttribute("capture", "environment");
    // Some phones only report back for inputs that are on the page.
    input.style.display = "none";
    document.body.append(input);
    const finish = () => {
      resolve(Array.from(input.files ?? []));
      input.remove();
    };
    input.addEventListener("change", finish, { once: true });
    input.addEventListener("cancel", finish, { once: true });
    input.click();
  });
}

/**
 * Choose photos or videos. Phones get the gallery drawer (see GalleryDrawer);
 * desktop goes straight to the file window. Resolves empty if cancelled.
 */
export function pickMedia(options: PickOptions): Promise<File[]> {
  if (isDesktopViewport()) {
    const accept = options.kinds.map((kind) => `${kind}/*`);
    if (options.documents) accept.push(options.documents);
    return openNativeChooser(accept.join(","), { multiple: options.multiple });
  }
  request?.resolve([]);
  return new Promise((resolve) => publish({ options, resolve }));
}

export function finishPick(files: File[]) {
  request?.resolve(files);
  publish(null);
}

export function usePickRequest() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => request,
    () => null,
  );
}

/* Recently chosen media, kept only on this device.
   Websites are never shown the phone's own gallery, so this is what lets the
   drawer open on real pictures instead of an empty grid. */

export type MediaItem = {
  id: string;
  file: File;
  thumb: Blob | null;
  addedAt: number;
};

const DB = "naijaeats-media";
const STORE = "recent";
const KEEP = 24;
const MAX_BYTES = 25 * 1024 * 1024;

function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: "id" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const result = run(tx.objectStore(STORE));
      tx.oncomplete = () => {
        resolve(result.result);
        db.close();
      };
      tx.onerror = tx.onabort = () => {
        reject(tx.error);
        db.close();
      };
    };
  });
}

/** Private browsing and full disks can refuse storage; the drawer still works. */
const quietly = async <T>(work: Promise<T>, fallback: T) => {
  try {
    return await work;
  } catch {
    return fallback;
  }
};

export async function loadRecentMedia(): Promise<MediaItem[]> {
  const items = await quietly(
    withStore<MediaItem[]>("readonly", (store) => store.getAll()),
    [],
  );
  return items.sort((a, b) => b.addedAt - a.addedAt);
}

export async function rememberMedia(items: MediaItem[]) {
  for (const item of items) {
    if (item.file.size > MAX_BYTES) continue;
    await quietly(
      withStore<IDBValidKey>("readwrite", (store) => store.put(item)),
      "",
    );
  }
  const stale = (await loadRecentMedia()).slice(KEEP);
  for (const item of stale) {
    await quietly(
      withStore<undefined>("readwrite", (store) => store.delete(item.id)),
      undefined,
    );
  }
}

/** Called on sign-out, so a shared phone never shows someone else's pictures. */
export const forgetMedia = () =>
  quietly(
    withStore<undefined>("readwrite", (store) => store.clear()),
    undefined,
  );

const THUMB = 320;

function shrink(source: CanvasImageSource, width: number, height: number) {
  const side = Math.min(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = THUMB;
  canvas
    .getContext("2d")
    ?.drawImage(source, (width - side) / 2, (height - side) / 2, side, side, 0, 0, THUMB, THUMB);
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
}

function videoFrame(file: File) {
  return new Promise<Blob | null>((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const finish = (blob: Blob | null) => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(blob);
    };
    const timer = setTimeout(() => finish(null), 4000);
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onloadeddata = () => {
      video.currentTime = Math.min(0.2, (video.duration || 1) / 2);
    };
    video.onseeked = async () => finish(await shrink(video, video.videoWidth, video.videoHeight));
    video.onerror = () => finish(null);
    video.src = url;
  });
}

export async function toMediaItem(file: File): Promise<MediaItem> {
  let thumb: Blob | null = null;
  try {
    if (file.type.startsWith("video/")) thumb = await videoFrame(file);
    else {
      const bitmap = await createImageBitmap(file);
      thumb = await shrink(bitmap, bitmap.width, bitmap.height);
      bitmap.close();
    }
  } catch {
    // Formats the browser can't draw still upload; they just show an icon.
  }
  return {
    // The same picture chosen twice replaces itself rather than repeating.
    id: `${file.name}-${file.size}-${file.lastModified}`,
    file,
    thumb,
    addedAt: Date.now(),
  };
}

export const isVideoFile = (file: File) => file.type.startsWith("video/");
