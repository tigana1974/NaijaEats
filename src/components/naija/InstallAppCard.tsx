import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "@/components/icons";
import { onSplashExit, splashIsCovering } from "@/components/motion/env";

/** Chrome's install event; not in the DOM typings. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type Mode = "install" | "ios" | "android";

declare global {
  interface Window {
    __installPrompt?: Event;
  }
}

/** Runs while the page is parsing: the browser can offer the install before React has loaded. */
export const INSTALL_PROMPT_CAPTURE =
  'window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__installPrompt=e;window.dispatchEvent(new Event("naijaeats:installable"))});';

const HIDE_UNTIL_KEY = "naijaeats.install.hideUntil";
const DAY = 24 * 60 * 60 * 1000;
const SHOW_AFTER = 2500;

const hiddenForNow = () => {
  try {
    return Date.now() < Number(localStorage.getItem(HIDE_UNTIL_KEY));
  } catch {
    return false;
  }
};

const hideFor = (days: number) => {
  try {
    localStorage.setItem(HIDE_UNTIL_KEY, String(Date.now() + days * DAY));
  } catch {
    /* storage blocked */
  }
};

const isInstalledApp = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Phones whose browser gives us no install button, so we explain the steps. */
function manualMode(): Mode | null {
  const ua = navigator.userAgent;
  // Browsers inside other apps cannot add to the home screen.
  if (/FBAN|FBAV|Instagram|Line\/|TikTok|musical_ly|Snapchat|; wv\)/i.test(ua)) return null;
  if (
    /iPhone|iPad|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  )
    return "ios";
  return /Android/.test(ua) ? "android" : null;
}

function ShareGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="mx-0.5 inline-block h-4 w-4 align-[-3px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 15V3.5M8 7l4-4 4 4M8 10.5H6.5a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 6.5 20.5h11A1.5 1.5 0 0 0 19 19v-7a1.5 1.5 0 0 0-1.5-1.5H16" />
    </svg>
  );
}

/**
 * Offers the NaijaEats app shortly after the landing page loads. Android and
 * desktop Chrome/Edge open the browser's own installer; iPhones, and Android
 * browsers without an installer, get the Add to Home Screen steps.
 */
export function InstallAppCard() {
  const [mode, setMode] = useState<Mode | null>(null);
  const [mounted, setMounted] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    setMounted(true);
    if (isInstalledApp() || hiddenForNow()) return;
    let timer = 0;
    let ready = false;

    const show = () => {
      if (ready) setMode(window.__installPrompt ? "install" : manualMode());
    };
    const start = () => {
      timer = window.setTimeout(() => {
        ready = true;
        show();
      }, SHOW_AFTER);
    };
    const onInstalled = () => {
      window.__installPrompt = undefined;
      hideFor(365);
      setMode(null);
    };

    const offSplash = splashIsCovering() ? onSplashExit(start) : (start(), () => {});
    window.addEventListener("naijaeats:installable", show);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.clearTimeout(timer);
      offSplash();
      window.removeEventListener("naijaeats:installable", show);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = () => {
    hideFor(14);
    setMode(null);
  };

  const install = async () => {
    const event = window.__installPrompt as InstallPromptEvent | undefined;
    if (!event) return;
    // The browser allows each install event to be used once.
    window.__installPrompt = undefined;
    try {
      await event.prompt();
      if ((await event.userChoice).outcome === "accepted") setMode(null);
      else dismiss();
    } catch {
      setMode(null);
    }
  };

  if (!mounted) return null;

  // On <body>: the page wrapper has a transform, which would pin a fixed card to
  // the bottom of the page instead of the screen.
  return createPortal(
    <AnimatePresence>
      {mode && (
        <motion.aside
          aria-labelledby="install-app-title"
          initial={{ opacity: 0, y: reduceMotion ? 0 : 24 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.23, 1, 0.32, 1] } }}
          exit={{ opacity: 0, y: reduceMotion ? 0 : 12, transition: { duration: 0.18 } }}
          className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[60] mx-auto flex max-w-md items-center gap-3 rounded-[1.375rem] bg-white p-3 text-[#171714] shadow-float sm:left-auto sm:right-6 sm:mx-0 sm:w-[26rem] sm:bottom-6"
        >
          <img
            src="/icon-192.png"
            alt=""
            width={52}
            height={52}
            className="h-13 w-13 shrink-0 rounded-[0.875rem]"
          />
          <div className="min-w-0 flex-1">
            <h2 id="install-app-title" className="font-display text-[15px] font-bold leading-tight">
              Get the NaijaEats app
            </h2>
            <p className="mt-1 text-[13px] leading-snug text-black/65">
              {mode === "install" && "Order in a tap from your home screen."}
              {mode === "ios" && (
                <>
                  Tap <ShareGlyph />
                  Share, then{" "}
                  <strong className="font-semibold text-black">Add to Home Screen</strong>.
                </>
              )}
              {mode === "android" && (
                <>
                  Open your browser menu, then tap{" "}
                  <strong className="font-semibold text-black">Add to Home screen</strong>.
                </>
              )}
            </p>
          </div>
          {mode === "install" && (
            <button
              type="button"
              onClick={() => void install()}
              className="min-h-11 shrink-0 rounded-full bg-[#171714] px-5 text-sm font-bold text-white transition-transform duration-150 active:scale-[0.97]"
            >
              Install
            </button>
          )}
          <button
            type="button"
            onClick={dismiss}
            aria-label="Not now"
            className="-ml-1.5 grid h-11 w-9 shrink-0 place-items-center rounded-full text-black/55 transition-colors hover:text-black"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </motion.aside>
      )}
    </AnimatePresence>,
    document.body,
  );
}
