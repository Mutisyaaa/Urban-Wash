"use client";

import React, { useEffect, useRef, useState } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import { BUSINESS_CAL_URL } from "@/lib/contact";

const CAL_LINK = "urban-wash-express/schedule-a-pick-up";
const CAL_NAMESPACE = "urban-wash-pickup";

export interface CalBookingResult {
  dateIso: string;
  timeLabel: string;
  attendeeName?: string;
}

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
        const api: CalNamespaceFn = function (...nsArgs: unknown[]) {
          api.q = api.q || [];
          api.q.push(nsArgs);
        };
        api.q = [];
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

function parseCalBookingEvent(eventPayload: unknown): CalBookingResult | null {
  if (!eventPayload || typeof eventPayload !== "object") return null;

  const detail =
    "detail" in eventPayload &&
    eventPayload.detail &&
    typeof eventPayload.detail === "object"
      ? (eventPayload.detail as Record<string, unknown>)
      : (eventPayload as Record<string, unknown>);

  const data =
    "data" in detail && detail.data && typeof detail.data === "object"
      ? (detail.data as Record<string, unknown>)
      : detail;

  const rawStart =
    (typeof data.startTime === "string" && data.startTime) ||
    (typeof data.date === "string" && data.date) ||
    (data.booking &&
    typeof data.booking === "object" &&
    typeof (data.booking as Record<string, unknown>).startTime === "string"
      ? ((data.booking as Record<string, unknown>).startTime as string)
      : null);

  if (!rawStart) return null;

  const startDate = new Date(rawStart);
  if (Number.isNaN(startDate.getTime())) return null;

  const year = startDate.getFullYear();
  const month = String(startDate.getMonth() + 1).padStart(2, "0");
  const day = String(startDate.getDate()).padStart(2, "0");
  const dateIso = `${year}-${month}-${day}`;

  const startFormatted = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(startDate);

  const rawEnd =
    (typeof data.endTime === "string" && data.endTime) ||
    (data.booking &&
    typeof data.booking === "object" &&
    typeof (data.booking as Record<string, unknown>).endTime === "string"
      ? ((data.booking as Record<string, unknown>).endTime as string)
      : null);

  let timeLabel = startFormatted;
  if (rawEnd) {
    const endDate = new Date(rawEnd);
    if (!Number.isNaN(endDate.getTime())) {
      const endFormatted = new Intl.DateTimeFormat("en-US", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(endDate);
      timeLabel = `${startFormatted} - ${endFormatted}`;
    }
  }

  let attendeeName: string | undefined;
  const attendees =
    Array.isArray(data.attendees) && data.attendees.length > 0
      ? data.attendees
      : data.booking &&
          typeof data.booking === "object" &&
          Array.isArray((data.booking as Record<string, unknown>).attendees)
        ? ((data.booking as Record<string, unknown>).attendees as unknown[])
        : null;

  if (attendees && attendees[0] && typeof attendees[0] === "object") {
    const first = attendees[0] as Record<string, unknown>;
    if (typeof first.name === "string" && first.name.trim()) {
      attendeeName = first.name.trim();
    }
  }

  return { dateIso, timeLabel, attendeeName };
}

export function CalInlineScheduler({
  prefillName,
  prefillEmail,
  prefillNotes,
  onBooked,
}: {
  prefillName?: string;
  prefillEmail?: string;
  prefillNotes?: string;
  onBooked: (result: CalBookingResult) => void;
}) {
  const [calReady, setCalReady] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const onBookedRef = useRef(onBooked);
  useEffect(() => {
    onBookedRef.current = onBooked;
  }, [onBooked]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = "";
    initCalEmbedScript();

    const cal = window.Cal;
    if (!cal) return;

    cal("init", CAL_NAMESPACE, { origin: "https://app.cal.com" });
    const ns = cal.ns?.[CAL_NAMESPACE];
    if (ns) {
      const config: Record<string, string> = {
        layout: "month_view",
        theme: "light",
      };
      if (prefillName?.trim()) config.name = prefillName.trim();
      if (prefillEmail?.trim()) config.email = prefillEmail.trim();
      if (prefillNotes?.trim()) config.notes = prefillNotes.trim();

      ns("inline", {
        elementOrSelector: "#urban-wash-cal-step-inline",
        config,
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

      const handleEvent = (e: unknown) => {
        const parsed = parseCalBookingEvent(e);
        if (parsed) {
          onBookedRef.current(parsed);
        }
      };

      ns("on", { action: "bookingSuccessfulV2", callback: handleEvent });
      ns("on", { action: "bookingSuccessful", callback: handleEvent });
    }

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
  }, [prefillName, prefillEmail, prefillNotes]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white">
      {!calReady && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-white/95 p-6 text-center">
          <Loader2
            className="h-6 w-6 animate-spin text-[#1B75FF]"
            aria-hidden="true"
          />
          <p className="text-xs font-bold text-[#0B1F3A]">
            Loading live pickup calendar...
          </p>
          <a
            href={BUSINESS_CAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B75FF] hover:underline"
          >
            <span>Open on Cal.com</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      )}

      <div
        id="urban-wash-cal-step-inline"
        ref={containerRef}
        className="min-h-[540px] w-full overflow-auto"
      />
    </div>
  );
}
