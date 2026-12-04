"use client";

import React, { useEffect, useRef, useState } from "react";
import { Calendar, ClipboardList, ExternalLink, Loader2 } from "lucide-react";
import { BUSINESS_CAL_URL } from "@/lib/contact";

const CAL_LINK = "urban-wash-express/schedule-a-pick-up";
const CAL_NAMESPACE = "urban-wash-pickup";

type CalNamespaceFn = ((...args: unknown[]) => void) & {
  q?: unknown[];
};

declare global {
  interface Window {
    Cal?: {
      (...args: unknown[]): void;
      loaded?: boolean;
      ns?: Record<string, CalNamespaceFn>;
      q?: unknown[];
    };
  }
}

function initCalEmbedScript() {
  if (typeof window === "undefined") return;

  if (!window.Cal) {
    const calFn = function (...args: unknown[]) {
      const cal = window.Cal;
      if (!cal) return;
      if (!cal.loaded) {
        cal.ns = {};
        cal.q = cal.q || [];
        const script = document.createElement("script");
        script.src = "https://app.cal.com/embed/embed.js";
        script.async = true;
        document.head.appendChild(script);
        cal.loaded = true;
      }
      if (args[0] === "init") {
        const namespace = args[1];
        const api = function (...nsArgs: unknown[]) {
          api.q.push(nsArgs);
        };
        api.q = [] as unknown[];
        if (typeof namespace === "string") {
          cal.ns = cal.ns || {};
          cal.ns[namespace] = cal.ns[namespace] || api;
          cal.ns[namespace].q = cal.ns[namespace].q || [];
          cal.ns[namespace].q.push(args);
          cal.q = cal.q || [];
          cal.q.push(["initNamespace", namespace]);
        } else {
          cal.q = cal.q || [];
          cal.q.push(args);
        }
        return;
      }
      cal.q = cal.q || [];
      cal.q.push(args);
    };
    window.Cal = calFn as Window["Cal"];
  }
}

export function BookingModeContainer({
  initialMode = "order",
  children,
}: {
  initialMode?: "order" | "calendar";
  children: React.ReactNode;
}) {
  const [mode, setMode] = useState<"order" | "calendar">(initialMode);
  const [calReady, setCalReady] = useState(false);
  const calContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mode !== "calendar") return;

    const container = calContainerRef.current;
    if (!container) return;

    // Clear previous embed DOM if re-mounting tab
    container.innerHTML = "";
    initCalEmbedScript();

    const cal = window.Cal;
    if (!cal) return;

    cal("init", CAL_NAMESPACE, { origin: "https://app.cal.com" });
    const ns = cal.ns?.[CAL_NAMESPACE];
    if (ns) {
      ns("inline", {
        elementOrSelector: "#urban-wash-cal-inline",
        config: { layout: "month_view", theme: "light" },
        calLink: CAL_LINK,
      });
      ns("ui", {
        theme: "light",
        cssVarsPerTheme: {
          light: { "cal-brand": "#1B75FF" },
          dark: { "cal-brand": "#38BDF8" },
        },
        hideEventTypeDetails: false,
        layout: "month_view",
      });
    }

    // Observe when Cal.com injects its iframe
    const observer = new MutationObserver(() => {
      if (container.querySelector("iframe")) {
        setCalReady(true);
        observer.disconnect();
      }
    });
    observer.observe(container, { childList: true, subtree: true });

    const fallbackTimer = setTimeout(() => setCalReady(true), 4000);

    return () => {
      observer.disconnect();
      clearTimeout(fallbackTimer);
    };
  }, [mode]);

  return (
    <div className="mx-auto max-w-5xl">
      {/* Mode Switcher */}
      <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Booking method"
          className="grid grid-cols-2 gap-2 sm:inline-flex"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "order"}
            onClick={() => setMode("order")}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm ${
              mode === "order"
                ? "bg-[#1B75FF] text-white shadow-sm shadow-blue-600/20"
                : "text-slate-600 hover:bg-slate-100 hover:text-[#0B1F3A]"
            }`}
          >
            <ClipboardList className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Order &amp; KSh Calculator</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === "calendar"}
            onClick={() => {
              setCalReady(false);
              setMode("calendar");
            }}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm ${
              mode === "calendar"
                ? "bg-[#1B75FF] text-white shadow-sm shadow-blue-600/20"
                : "text-slate-600 hover:bg-slate-100 hover:text-[#0B1F3A]"
            }`}
          >
            <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Live Pickup Calendar</span>
          </button>
        </div>

        <a
          href={BUSINESS_CAL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-[#0B1F3A] transition hover:border-[#1B75FF] hover:text-[#1B75FF]"
        >
          <span>Open Cal.com in New Tab</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      {mode === "calendar" ? (
        <section
          aria-label="Urban Wash Express Cal.com Pickup Calendar"
          className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-[#0B1F3A] px-6 py-4 text-white">
            <div>
              <h1 className="text-lg font-extrabold tracking-tight sm:text-xl">
                Schedule a Free Pickup
              </h1>
              <p className="text-xs text-sky-200/90">
                Choose your preferred pickup date and time directly on our live
                Urban Wash Express calendar.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMode("order")}
              className="rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20"
            >
              Switch to KSh Price Calculator →
            </button>
          </div>

          <div className="relative min-h-[640px] w-full bg-white p-2 sm:p-4">
            {!calReady && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-white/95 text-slate-500">
                <Loader2
                  className="h-7 w-7 animate-spin text-[#1B75FF]"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-[#0B1F3A]">
                  Loading Urban Wash Express pickup calendar...
                </p>
                <a
                  href={BUSINESS_CAL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1B75FF] hover:underline"
                >
                  <span>Or open directly on Cal.com</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
            )}

            <div
              id="urban-wash-cal-inline"
              ref={calContainerRef}
              className="min-h-[620px] w-full overflow-auto"
            />
          </div>
        </section>
      ) : (
        children
      )}
    </div>
  );
}
