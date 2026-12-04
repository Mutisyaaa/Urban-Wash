import React from "react";
import { BUSINESS_TAGLINE } from "@/lib/contact";

interface BrandLogoProps {
  variant?: "light" | "dark";
  compact?: boolean;
  showTagline?: boolean;
}

export function BrandLogo({
  variant = "dark",
  compact = false,
  showTagline = true,
}: BrandLogoProps) {
  const urbanColor = variant === "light" ? "text-white" : "text-[#1E3A5F]";
  const washColor = variant === "light" ? "text-[#38BDF8]" : "text-[#29ABE2]";
  const taglineColor =
    variant === "light" ? "text-sky-200/90" : "text-[#1E3A5F]/80";
  const machineStroke = variant === "light" ? "#FFFFFF" : "#1E3A5F";
  const machineBodyFill = variant === "light" ? "#FFFFFF" : "#1E3A5F";
  const drumBg = variant === "light" ? "#0B1F3A" : "#FFFFFF";

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className={`relative flex shrink-0 items-center justify-center ${
          compact ? "h-10 w-10" : "h-11 w-11"
        }`}
      >
        <svg
          viewBox="0 0 48 48"
          fill="none"
          aria-hidden="true"
          className="h-full w-full"
        >
          {/* Splash bubbles left */}
          <circle cx="5.5" cy="24" r="1.8" fill="#38BDF8" />
          <circle cx="8" cy="19" r="1.2" fill="#38BDF8" />
          <circle cx="4.5" cy="29.5" r="1.1" fill="#7DD3FC" />

          {/* Washing machine body */}
          <rect
            x="11"
            y="6"
            width="28"
            height="31"
            rx="4.5"
            fill={machineBodyFill}
          />

          {/* Top control panel divider & buttons */}
          <rect
            x="14.5"
            y="9.2"
            width="9.5"
            height="2.4"
            rx="1.2"
            fill={drumBg}
          />
          <circle cx="29.5" cy="10.4" r="1.4" fill="#38BDF8" />
          <circle cx="34" cy="10.4" r="1.4" fill={drumBg} />
          <line
            x1="11"
            y1="14.2"
            x2="39"
            y2="14.2"
            stroke={drumBg}
            strokeWidth="1.4"
          />

          {/* Circular drum */}
          <circle cx="25" cy="25.5" r="8.6" fill={drumBg} />
          <circle
            cx="25"
            cy="25.5"
            r="6.4"
            stroke={machineStroke}
            strokeWidth="1.6"
            fill="none"
          />

          {/* Water wave inside drum */}
          <path
            d="M19.4 26.2C20.9 24.7 22.8 24.7 24.4 25.9C26 27.1 28.1 27.1 30.6 25.4C30.4 28.8 28 31.3 25 31.3C22 31.3 19.7 29.1 19.4 26.2Z"
            fill="#38BDF8"
          />

          {/* Curved water splash swoosh underneath */}
          <path
            d="M7 33.5C11.5 40.5 21.5 42.5 31.5 39C36.5 37.2 40.5 34.5 43.5 31.5C39.2 38.2 31.5 43.5 22 43.5C14.5 43.5 9.2 39.8 7 33.5Z"
            fill="#38BDF8"
          />
          <path
            d="M9.5 31.5C13.5 37.2 21.5 39.2 29.5 37C22.5 37.8 14.8 36 9.5 31.5Z"
            fill="#7DD3FC"
          />
        </svg>
      </span>

      <span className="flex flex-col leading-none">
        <span
          className={`flex items-baseline gap-1 font-black tracking-tight uppercase ${
            compact ? "text-base sm:text-lg" : "text-xl"
          }`}
        >
          <span className={urbanColor}>URBAN</span>
          <span className={washColor}>WASH</span>
        </span>
        {showTagline && (
          <span
            className={`mt-0.5 text-[9.5px] font-bold tracking-[0.14em] uppercase ${taglineColor}`}
          >
            {BUSINESS_TAGLINE}
          </span>
        )}
      </span>
    </span>
  );
}
