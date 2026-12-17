"use client";

import { useEffect, useState } from "react";

export const INTRO_STORAGE_KEY = "topclues-intro-seen";

export function FirstVisitIntro() {
  const [leaving, setLeaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (!root.classList.contains("intro-pending")) {
      setDone(true);
      return;
    }
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const leaveTimer = window.setTimeout(() => setLeaving(true), reduceMotion ? 250 : 1850);
    const finishTimer = window.setTimeout(
      () => {
        root.classList.remove("intro-pending");
        try {
          window.localStorage.setItem(INTRO_STORAGE_KEY, "1");
        } catch {
          // storage unavailable - still complete the intro
        }
        setDone(true);
      },
      reduceMotion ? 450 : 2350
    );
    return () => {
      window.clearTimeout(leaveTimer);
      window.clearTimeout(finishTimer);
    };
  }, []);

  if (done) return null;

  return (
    <div
      className={`intro-overlay${leaving ? " intro-leaving" : ""}`}
      aria-hidden="true"
      data-testid="intro-overlay"
    >
      <div className="intro-content">
        <div className="intro-brand">
          <span className="intro-logo">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true">
              <path
                d="M12 20.5s-7-4.2-7-10.1A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7 2.8c0 5.9-7 10.1-7 10.1Z"
                fill="currentColor"
                opacity="0.18"
              />
              <path
                d="M12 20.5s-7-4.2-7-10.1A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7 2.8c0 5.9-7 10.1-7 10.1Z"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinejoin="round"
              />
              <path
                d="M12 11v5M9.5 13.5h5"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <div className="text-left leading-tight">
            <p className="font-display text-[20px] font-semibold text-ink">Topclues</p>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted">
              CRM
            </p>
          </div>
        </div>

        <div className="intro-card">
          <svg
            viewBox="0 0 360 190"
            className="intro-graph w-full"
            role="presentation"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="intro-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0e7c6b" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#0e7c6b" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="intro-bar" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0e7c6b" />
                <stop offset="100%" stopColor="#7cc7b9" />
              </linearGradient>
            </defs>

            {[40, 70, 100, 130, 160].map((y) => (
              <line
                key={y}
                x1="18"
                x2="342"
                y1={y}
                y2={y}
                stroke="#dfe8e5"
                strokeWidth="1"
                strokeDasharray={y === 160 ? undefined : "3 5"}
              />
            ))}

            {[
              { x: 30, h: 38 },
              { x: 78, h: 58 },
              { x: 126, h: 48 },
              { x: 174, h: 86 },
              { x: 222, h: 72 },
              { x: 270, h: 108 },
              { x: 306, h: 132 },
            ].map((bar, i) => (
              <rect
                key={bar.x}
                className="intro-bar"
                x={bar.x}
                y={160 - bar.h}
                width={bar.x === 306 ? 22 : 26}
                height={bar.h}
                rx="6"
                fill="url(#intro-bar)"
                opacity={bar.x === 306 ? 1 : 0.42}
                style={{ animationDelay: `${0.12 + i * 0.07}s` }}
              />
            ))}

            <path
              className="intro-area"
              d="M40 130 L86 104 L132 112 L178 76 L224 84 L270 50 L318 30 L318 160 L40 160 Z"
              fill="url(#intro-area)"
            />
            <path
              className="intro-line"
              d="M40 130 L86 104 L132 112 L178 76 L224 84 L270 50 L318 30"
              fill="none"
              stroke="#0e7c6b"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {[
              { x: 86, y: 104, delay: 0.5 },
              { x: 132, y: 112, delay: 0.66 },
              { x: 178, y: 76, delay: 0.82 },
              { x: 224, y: 84, delay: 0.98 },
              { x: 270, y: 50, delay: 1.14 },
            ].map((dot) => (
              <circle
                key={dot.x}
                className="intro-dot"
                cx={dot.x}
                cy={dot.y}
                r="4.5"
                fill="#ffffff"
                stroke="#0e7c6b"
                strokeWidth="3"
                style={{ animationDelay: `${dot.delay}s` }}
              />
            ))}

            <circle className="intro-pulse-ring" cx="318" cy="30" r="13" fill="#0e7c6b" opacity="0.16" />
            <circle className="intro-dot intro-dot-final" cx="318" cy="30" r="6" fill="#0e7c6b" style={{ animationDelay: "1.3s" }} />
            <circle className="intro-dot-final-inner" cx="318" cy="30" r="2.4" fill="#ffffff" />
          </svg>
        </div>

        <p className="intro-caption">
          Preparing your clinic overview
          <span className="intro-dots">
            <span />
            <span />
            <span />
          </span>
        </p>
      </div>
    </div>
  );
}
