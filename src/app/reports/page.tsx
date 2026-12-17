"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Sparkles,
  Target,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import { apiGet } from "@/lib/api";
import {
  LEAD_STATUS_LABELS,
  type Lead,
  type LeadStatus,
  type ReportsData,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { Avatar, Button, Card, EmptyState, Skeleton } from "@/components/ui";

type RangeKey = "7d" | "30d" | "90d" | "all";

const RANGES: Array<{ key: RangeKey; label: string }> = [
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "90d", label: "90 days" },
  { key: "all", label: "All time" },
];

const DAY_MS = 86_400_000;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const SOURCE_COLORS: Record<string, string> = {
  Website: "#0e7c6b",
  "Meta Lead Ads": "#2563eb",
  "Google Ads": "#d97706",
  Instagram: "#8b5cf6",
  WhatsApp: "#0ea5a4",
  Referral: "#e11d48",
  Camp: "#0891b2",
  "Walk-in": "#64748b",
  Phone: "#ea580c",
  Social: "#db2777",
};

const FALLBACK_COLORS = [
  "#0e7c6b",
  "#2563eb",
  "#d97706",
  "#8b5cf6",
  "#e11d48",
  "#0891b2",
  "#ea580c",
  "#65a30d",
];

const DEPT_COLORS = [
  "#0e7c6b",
  "#2563eb",
  "#8b5cf6",
  "#d97706",
  "#0891b2",
  "#e11d48",
  "#65a30d",
  "#ea580c",
];

const PIPELINE_STAGES: LeadStatus[] = ["new", "contacted", "qualified", "converted"];

const PIPELINE_STYLE: Record<string, string> = {
  new: "from-slate-500 to-slate-300",
  contacted: "from-sky-500 to-cyan-400",
  qualified: "from-emerald-500 to-teal-400",
  converted: "from-teal-600 to-emerald-400",
};

function sourceColor(source: string, index: number) {
  return SOURCE_COLORS[source] ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length];
}

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function shiftDays(d: Date, days: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

function shortDate(d: Date) {
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function buildBuckets(leads: Lead[], range: RangeKey) {
  const now = new Date();
  const end = shiftDays(startOfDay(now), 1).getTime();
  let startMs: number;
  let count: number;

  if (range === "7d") {
    count = 7;
    startMs = shiftDays(startOfDay(now), -6).getTime();
  } else if (range === "30d") {
    count = 10;
    startMs = shiftDays(startOfDay(now), -29).getTime();
  } else if (range === "90d") {
    count = 10;
    startMs = shiftDays(startOfDay(now), -89).getTime();
  } else {
    const times = leads
      .map((l) => new Date(l.created_at).getTime())
      .filter((t) => Number.isFinite(t));
    const earliest = times.length > 0 ? Math.min(...times) : startOfDay(now).getTime();
    startMs = startOfDay(new Date(earliest)).getTime();
    count = 8;
    if (end - startMs < count * DAY_MS) startMs = end - count * DAY_MS;
  }

  const span = (end - startMs) / count;
  const buckets = Array.from({ length: count }, (_, i) => ({
    start: startMs + i * span,
    value: 0,
  }));

  for (const lead of leads) {
    const t = new Date(lead.created_at).getTime();
    if (!Number.isFinite(t) || t < startMs || t >= end) continue;
    const index = Math.min(count - 1, Math.floor((t - startMs) / span));
    buckets[index].value += 1;
  }

  return buckets.map((b) => {
    const d = new Date(b.start);
    const label =
      range === "7d" ? d.toLocaleDateString("en-IN", { weekday: "short" }) : shortDate(d);
    return { label, value: b.value };
  });
}

function buildReport(data: ReportsData, range: RangeKey) {
  const now = new Date();
  const nowMs = now.getTime();
  const todayStart = startOfDay(now).getTime();
  const days = range === "7d" ? 7 : range === "30d" ? 30 : range === "90d" ? 90 : null;
  const startMs = days === null ? -Infinity : todayStart - (days - 1) * DAY_MS;

  const inRange = (iso: string | null | undefined) => {
    if (!iso) return false;
    const t = new Date(iso).getTime();
    return Number.isFinite(t) && t >= startMs;
  };

  const leadsInRange = data.leads.filter((l) => inRange(l.created_at));
  const patientsInRange = data.patients.filter((p) => inRange(p.created_at));
  const followupsInRange = data.follow_ups.filter((f) => inRange(f.created_at));
  const tasksInRange = data.tasks.filter((t) => inRange(t.created_at));

  let prevLeads: number | null = null;
  if (days !== null) {
    const prevStart = startMs - days * DAY_MS;
    prevLeads = data.leads.filter((l) => {
      const t = new Date(l.created_at).getTime();
      return t >= prevStart && t < startMs;
    }).length;
  }
  const leadDelta =
    prevLeads !== null && prevLeads > 0
      ? Math.round(((leadsInRange.length - prevLeads) / prevLeads) * 100)
      : null;

  const pipeline: Record<LeadStatus, number> = {
    new: 0,
    contacted: 0,
    qualified: 0,
    converted: 0,
    lost: 0,
  };
  for (const l of leadsInRange) pipeline[l.status] += 1;

  const conversionRate =
    leadsInRange.length > 0 ? Math.round((pipeline.converted / leadsInRange.length) * 100) : 0;

  const fuDone = followupsInRange.filter((f) => f.status === "done").length;
  const fuPending = followupsInRange.filter((f) => f.status === "pending").length;
  const fuCancelled = followupsInRange.filter((f) => f.status === "cancelled").length;
  const fuOverdue = followupsInRange.filter(
    (f) =>
      f.status === "pending" &&
      (f.is_overdue ?? new Date(f.due_at).getTime() < nowMs)
  ).length;
  const fuRate = fuDone + fuPending > 0 ? Math.round((fuDone / (fuDone + fuPending)) * 100) : 0;

  const taskDone = tasksInRange.filter((t) => t.status === "done").length;
  const taskDoing = tasksInRange.filter((t) => t.status === "in_progress").length;
  const taskTodo = tasksInRange.filter((t) => t.status === "todo").length;

  const weekday = WEEKDAYS.map((label) => ({ label, value: 0, isPeak: false }));
  for (const l of leadsInRange) {
    const d = new Date(l.created_at);
    if (Number.isNaN(d.getTime())) continue;
    weekday[(d.getDay() + 6) % 7].value += 1;
  }
  const peakValue = Math.max(...weekday.map((w) => w.value), 0);
  let peakMarked = false;
  for (const w of weekday) {
    if (w.value === peakValue && peakValue > 0 && !peakMarked) {
      w.isPeak = true;
      peakMarked = true;
    }
  }
  const peakDay = weekday.find((w) => w.isPeak)?.label ?? "—";

  const sourceMap = new Map<string, { leads: number; converted: number }>();
  for (const l of leadsInRange) {
    const cur = sourceMap.get(l.source) ?? { leads: 0, converted: 0 };
    cur.leads += 1;
    if (l.status === "converted") cur.converted += 1;
    sourceMap.set(l.source, cur);
  }
  const sourcePerf = Array.from(sourceMap.entries())
    .map(([source, v]) => ({
      source,
      leads: v.leads,
      converted: v.converted,
      rate: v.leads > 0 ? Math.round((v.converted / v.leads) * 100) : 0,
    }))
    .sort((a, b) => b.leads - a.leads || b.converted - a.converted)
    .map((s, i) => ({ ...s, color: sourceColor(s.source, i) }));

  const topSource = sourcePerf[0] ?? null;

  const deptMap = new Map<string, { leads: number; patients: number }>();
  for (const l of leadsInRange) {
    if (!l.department) continue;
    const cur = deptMap.get(l.department) ?? { leads: 0, patients: 0 };
    cur.leads += 1;
    deptMap.set(l.department, cur);
  }
  for (const p of patientsInRange) {
    if (!p.department) continue;
    const cur = deptMap.get(p.department) ?? { leads: 0, patients: 0 };
    cur.patients += 1;
    deptMap.set(p.department, cur);
  }
  const departments = Array.from(deptMap.entries())
    .map(([name, v]) => ({ name, leads: v.leads, patients: v.patients }))
    .sort((a, b) => b.leads + b.patients - (a.leads + a.patients))
    .slice(0, 8)
    .map((d, i) => ({ ...d, color: DEPT_COLORS[i % DEPT_COLORS.length] }));

  const workload = data.staff
    .map((staff) => {
      const followups = data.follow_ups.filter(
        (f) => f.status === "pending" && f.assigned_to === staff.id
      ).length;
      const tasks = data.tasks.filter(
        (t) => t.status !== "done" && t.assigned_to === staff.id
      ).length;
      return { staff, followups, tasks, total: followups + tasks };
    })
    .sort((a, b) => b.total - a.total);

  const rangeLabel =
    range === "7d"
      ? "Last 7 days"
      : range === "30d"
      ? "Last 30 days"
      : range === "90d"
      ? "Last 90 days"
      : "All time";
  const rangePhrase =
    range === "all" ? "across your full history" : `in the ${rangeLabel.toLowerCase()}`;

  const insight =
    leadsInRange.length === 0
      ? `No enquiries landed ${rangePhrase} yet. Switch the range or add a lead to see the story unfold.`
      : `${leadsInRange.length} enquir${leadsInRange.length === 1 ? "y" : "ies"} landed ${rangePhrase}.${
          topSource ? ` ${topSource.source} led the way with ${topSource.leads}.` : ""
        }${peakValue > 0 ? ` ${peakDay} is your busiest day.` : ""}`;

  return {
    rangeLabel,
    rangePhrase,
    insight,
    leadsInRange,
    patientsInRange,
    followupsInRange,
    tasksInRange,
    prevLeads,
    leadDelta,
    pipeline,
    conversionRate,
    fuDone,
    fuPending,
    fuCancelled,
    fuOverdue,
    fuRate,
    taskDone,
    taskDoing,
    taskTodo,
    weekday,
    peakDay,
    peakValue,
    sourcePerf,
    topSource,
    departments,
    workload,
    buckets: buildBuckets(data.leads, range),
  };
}

/* ------------------------------------------------------------------ Charts */

function buildSmoothPath(coords: Array<{ x: number; y: number }>) {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i - 1] ?? coords[i];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[i + 2] ?? p2;
    const t = 0.18;
    const c1x = p1.x + (p2.x - p0.x) * t;
    const c1y = p1.y + (p2.y - p0.y) * t;
    const c2x = p2.x - (p3.x - p1.x) * t;
    const c2y = p2.y - (p3.y - p1.y) * t;
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

function InflowChart({ points }: { points: Array<{ label: string; value: number }> }) {
  const [active, setActive] = useState<number | null>(null);
  const W = 640;
  const H = 240;
  const padX = 16;
  const padTop = 22;
  const padBottom = 14;
  const plotW = W - padX * 2;
  const plotH = H - padTop - padBottom;
  const baseY = padTop + plotH;
  const n = points.length;
  const max = Math.max(1, ...points.map((p) => p.value));

  const coords = points.map((p, i) => ({
    x: padX + ((i + 0.5) / n) * plotW,
    y: padTop + plotH - (p.value / max) * plotH,
  }));
  const linePath = buildSmoothPath(coords);
  const areaPath =
    n > 0
      ? `${linePath} L ${coords[n - 1].x} ${baseY} L ${coords[0].x} ${baseY} Z`
      : "";

  function handleMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || n === 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * W;
    const rel = ((svgX - padX) / plotW) * n;
    const idx = Math.max(0, Math.min(n - 1, Math.floor(rel)));
    setActive(idx);
  }

  const activePoint = active !== null ? points[active] : null;
  const activeCoord = active !== null ? coords[active] : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-none select-none"
        role="img"
        aria-label="Enquiries over time"
        onMouseMove={handleMove}
        onMouseLeave={() => setActive(null)}
      >
        <defs>
          <linearGradient id="inflow-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0e7c6b" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#0e7c6b" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="inflow-line" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#0e7c6b" />
            <stop offset="100%" stopColor="#22b8a0" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((t) => {
          const y = padTop + plotH * (1 - t);
          return (
            <line
              key={t}
              x1={padX}
              x2={W - padX}
              y1={y}
              y2={y}
              stroke="#dfe8e5"
              strokeDasharray={t === 0 ? "0" : "4 6"}
            />
          );
        })}

        <path d={areaPath} fill="url(#inflow-area)" className="chart-area" />
        <path
          d={linePath}
          fill="none"
          stroke="url(#inflow-line)"
          strokeWidth="2.6"
          strokeLinecap="round"
          className="chart-line"
          pathLength={1}
        />

        {activeCoord ? (
          <line
            x1={activeCoord.x}
            x2={activeCoord.x}
            y1={padTop}
            y2={baseY}
            stroke="#0e7c6b"
            strokeWidth="1"
            strokeDasharray="3 4"
            opacity="0.45"
          />
        ) : null}

        {coords.map((c, i) => (
          <circle
            key={i}
            cx={c.x}
            cy={c.y}
            r={active === i ? 6 : 3.4}
            fill={active === i ? "#0e7c6b" : "#ffffff"}
            stroke="#0e7c6b"
            strokeWidth="2"
            style={{ transition: "r 0.15s ease, fill 0.15s ease" }}
          />
        ))}
      </svg>

      <div
        className="mt-1 grid gap-0 text-[10.5px] font-medium text-muted"
        style={{
          gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`,
          paddingLeft: `${(padX / W) * 100}%`,
          paddingRight: `${(padX / W) * 100}%`,
        }}
      >
        {points.map((p, i) => (
          <span
            key={i}
            className={cn(
              "text-center",
              n > 6 && i % 2 === 1 ? "hidden sm:block" : ""
            )}
          >
            {p.label}
          </span>
        ))}
      </div>

      {activePoint && activeCoord ? (
        <div
          className="pointer-events-none absolute z-10 rounded-xl border border-line bg-surface px-3 py-2 shadow-lg shadow-ink/10"
          style={{
            left: `clamp(66px, ${(activeCoord.x / W) * 100}%, calc(100% - 66px))`,
            top: `${(activeCoord.y / H) * 100}%`,
            transform: "translate(-50%, calc(-100% - 12px))",
          }}
        >
          <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-faint">
            {activePoint.label}
          </p>
          <p className="font-display text-[18px] font-semibold leading-tight tabular-nums text-ink">
            {activePoint.value}{" "}
            <span className="font-sans text-[11px] font-medium text-muted">
              {activePoint.value === 1 ? "enquiry" : "enquiries"}
            </span>
          </p>
        </div>
      ) : null}
    </div>
  );
}

interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

function SourceDonut({ items }: { items: DonutSegment[] }) {
  const [active, setActive] = useState<number | null>(null);
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const R = 66;
  const C = 2 * Math.PI * R;

  let offset = 0;
  const segments = items.map((item) => {
    const frac = total > 0 ? item.value / total : 0;
    const len = frac * C;
    const seg = { ...item, frac, len, start: offset };
    offset += len;
    return seg;
  });

  const activeItem = active !== null ? segments[active] : null;

  return (
    <div>
      <div className="relative mx-auto h-[186px] w-[186px]">
        <svg viewBox="0 0 180 180" className="h-full w-full">
          <circle
            cx="90"
            cy="90"
            r={R}
            fill="none"
            stroke="#eef4f2"
            strokeWidth="18"
          />
          <g transform="rotate(-90 90 90)">
            {segments.map((seg, i) => {
              if (seg.value === 0) return null;
              const gap = segments.length > 1 ? 3 : 0;
              const dash = Math.max(seg.len - gap, 0.5);
              const isActive = active === i;
              return (
                <circle
                  key={seg.label}
                  cx="90"
                  cy="90"
                  r={R}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={isActive ? 24 : 18}
                  strokeDasharray={`${dash} ${C - dash}`}
                  strokeDashoffset={-seg.start}
                  className="chart-ring-seg cursor-pointer"
                  style={{
                    opacity: active === null || isActive ? 1 : 0.28,
                    animationDelay: `${i * 70}ms`,
                  }}
                  onMouseEnter={() => setActive(i)}
                  onMouseLeave={() => setActive(null)}
                />
              );
            })}
          </g>
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-[30px] font-semibold leading-none tabular-nums text-ink">
            {activeItem ? activeItem.value : total}
          </span>
          <span className="mt-1 max-w-[110px] truncate text-center text-[11px] font-medium text-muted">
            {activeItem ? activeItem.label : "total enquiries"}
          </span>
        </div>
      </div>

      <div className="mt-4 space-y-0.5">
        {segments.length === 0 ? (
          <p className="py-4 text-center text-[12px] text-muted">
            No enquiries in this range yet.
          </p>
        ) : (
          segments.map((seg, i) => (
            <button
              key={seg.label}
              type="button"
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors",
                active === i ? "bg-wash" : "hover:bg-wash/70"
              )}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: seg.color }}
              />
              <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-ink">
                {seg.label}
              </span>
              <span className="text-[11.5px] tabular-nums text-muted">{seg.value}</span>
              <span className="w-9 text-right text-[11px] font-semibold tabular-nums text-faint">
                {total > 0 ? Math.round(seg.frac * 100) : 0}%
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

function HeroGauge({ value }: { value: number }) {
  const R = 54;
  const C = 2 * Math.PI * R;
  const frac = Math.min(1, Math.max(0, value / 100));
  return (
    <div className="relative h-[142px] w-[142px] shrink-0">
      <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
        <defs>
          <linearGradient id="hero-gauge" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#5eead4" />
            <stop offset="55%" stopColor="#a7f3d0" />
            <stop offset="100%" stopColor="#fde68a" />
          </linearGradient>
        </defs>
        <circle
          cx="70"
          cy="70"
          r={R}
          fill="none"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="11"
        />
        <circle
          cx="70"
          cy="70"
          r={R}
          fill="none"
          stroke="url(#hero-gauge)"
          strokeWidth="11"
          strokeLinecap="round"
          pathLength={1}
          className="chart-line"
          style={{ strokeDasharray: `${frac} 1` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-[30px] font-semibold leading-none tabular-nums text-white">
          {value}%
        </span>
        <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-teal-100/75">
          convert
        </span>
      </div>
    </div>
  );
}

function MiniSpark({ values }: { values: number[] }) {
  const w = 76;
  const h = 30;
  const max = Math.max(1, ...values);
  const pts = values
    .map((v, i) => {
      const x = values.length > 1 ? (i / (values.length - 1)) * w : w / 2;
      const y = h - 3 - (v / max) * (h - 8);
      return `${x},${y}`;
    })
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-8 w-[76px] overflow-visible">
      <polyline
        points={pts}
        fill="none"
        stroke="#0e7c6b"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        className="chart-line"
      />
    </svg>
  );
}

function MiniRing({ value, color }: { value: number; color: string }) {
  const frac = Math.min(1, Math.max(0, value / 100));
  return (
    <svg viewBox="0 0 44 44" className="h-11 w-11 -rotate-90">
      <circle cx="22" cy="22" r="17" fill="none" stroke="#eef4f2" strokeWidth="5" />
      <circle
        cx="22"
        cy="22"
        r="17"
        fill="none"
        stroke={color}
        strokeWidth="5"
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray={`${frac} 1`}
        className="chart-line"
      />
    </svg>
  );
}

function DeltaChip({
  delta,
  isAll,
  sawPrev,
}: {
  delta: number | null;
  isAll: boolean;
  sawPrev: boolean;
}) {
  if (isAll) {
    return (
      <span className="rounded-full bg-wash px-2 py-0.5 text-[10.5px] font-semibold text-muted">
        All time
      </span>
    );
  }
  if (delta === null) {
    return (
      <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[10.5px] font-semibold text-primary-deep">
        {sawPrev ? "Flat" : "Fresh"}
      </span>
    );
  }
  const up = delta >= 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums",
        up ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger"
      )}
    >
      {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {Math.abs(delta)}%
    </span>
  );
}

function MetricCard({
  label,
  value,
  hint,
  icon: Icon,
  iconClass,
  blobClass,
  topRight,
  visual,
}: {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  iconClass: string;
  blobClass: string;
  topRight?: ReactNode;
  visual?: ReactNode;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(18,38,34,0.04)] transition-all hover:-translate-y-0.5 hover:border-line-strong hover:shadow-md hover:shadow-ink/5">
      <div
        className={cn(
          "pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full opacity-60 blur-2xl",
          blobClass
        )}
      />
      <div className="relative flex items-start justify-between gap-2">
        <span className={cn("inline-flex h-10 w-10 items-center justify-center rounded-xl", iconClass)}>
          <Icon className="h-[19px] w-[19px]" strokeWidth={2} />
        </span>
        {topRight}
      </div>
      <p className="relative mt-4 text-[12px] font-medium text-muted">{label}</p>
      <div className="relative mt-0.5 flex items-end justify-between gap-2">
        <p className="font-display text-[32px] font-semibold leading-none tabular-nums text-ink">
          {value}
        </p>
        {visual}
      </div>
      <p className="relative mt-2.5 text-[11.5px] font-medium text-muted">{hint}</p>
    </div>
  );
}

function ChartHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle: string;
  right?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h2 className="font-display text-[17px] font-semibold text-ink">{title}</h2>
        <p className="mt-0.5 text-[12px] text-muted">{subtitle}</p>
      </div>
      {right}
    </div>
  );
}

function PipelineBars({
  pipeline,
  total,
}: {
  pipeline: Record<LeadStatus, number>;
  total: number;
}) {
  const max = Math.max(1, ...PIPELINE_STAGES.map((s) => pipeline[s]));
  return (
    <div>
      <div className="space-y-3.5">
        {PIPELINE_STAGES.map((key, i) => {
          const count = pipeline[key];
          const share = total > 0 ? Math.round((count / total) * 100) : 0;
          return (
            <div key={key}>
              <div className="mb-1.5 flex items-center justify-between gap-2 text-[12.5px]">
                <span className="flex items-center gap-2 font-semibold text-ink">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-wash text-[10px] font-bold text-muted">
                    {i + 1}
                  </span>
                  {LEAD_STATUS_LABELS[key]}
                </span>
                <span className="flex items-center gap-2 tabular-nums text-muted">
                  <span className="rounded-full bg-wash px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                    {share}% of leads
                  </span>
                  <span className="w-5 text-right font-semibold text-ink">{count}</span>
                </span>
              </div>
              <div className="h-8 overflow-hidden rounded-xl bg-wash">
                <div
                  className={cn(
                    "chart-bar-grow h-full rounded-xl bg-gradient-to-r shadow-sm",
                    PIPELINE_STYLE[key]
                  )}
                  style={{
                    width: `${count > 0 ? Math.max((count / max) * 100, 10) : 0}%`,
                    animationDelay: `${i * 90}ms`,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex items-center justify-between rounded-xl border border-dashed border-line-strong bg-wash/40 px-3.5 py-2.5 text-[12px]">
        <span className="flex items-center gap-2 text-muted">
          <span className="h-2 w-2 rounded-full bg-danger/70" /> Lost after follow-up
        </span>
        <span className="flex items-center gap-1.5 font-semibold tabular-nums text-ink">
          {pipeline.lost}
          <span className="font-normal text-faint">
            · {total > 0 ? Math.round((pipeline.lost / total) * 100) : 0}% of leads
          </span>
        </span>
      </div>
    </div>
  );
}

function FollowUpHealth({
  done,
  pending,
  cancelled,
  overdue,
}: {
  done: number;
  pending: number;
  cancelled: number;
  overdue: number;
}) {
  const total = done + pending + cancelled;
  const base = done + pending;
  const rate = base > 0 ? Math.round((done / base) * 100) : 0;
  const R = 56;
  const C = 2 * Math.PI * R;
  const items = [
    { label: "Completed", value: done, color: "#0e7c6b" },
    { label: "Pending", value: pending, color: "#d97706" },
    { label: "Cancelled", value: cancelled, color: "#94a3b8" },
  ];
  let offset = 0;
  const segments = items.map((item) => {
    const frac = total > 0 ? item.value / total : 0;
    const len = frac * C;
    const seg = { ...item, frac, len, start: offset };
    offset += len;
    return seg;
  });

  return (
    <div>
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
        <div className="relative h-[164px] w-[164px] shrink-0">
          <svg viewBox="0 0 160 160" className="h-full w-full">
            <circle cx="80" cy="80" r={R} fill="none" stroke="#eef4f2" strokeWidth="16" />
            <g transform="rotate(-90 80 80)">
              {segments.map((seg, i) => {
                if (seg.value === 0) return null;
                const gap = segments.filter((s) => s.value > 0).length > 1 ? 2.5 : 0;
                const dash = Math.max(seg.len - gap, 0.5);
                return (
                  <circle
                    key={seg.label}
                    cx="80"
                    cy="80"
                    r={R}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="16"
                    strokeDasharray={`${dash} ${C - dash}`}
                    strokeDashoffset={-seg.start}
                    className="chart-ring-seg"
                    style={{ animationDelay: `${i * 90}ms` }}
                  />
                );
              })}
            </g>
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-display text-[30px] font-semibold leading-none tabular-nums text-ink">
              {rate}%
            </span>
            <span className="mt-1 text-[10.5px] font-medium text-muted">completion</span>
          </div>
        </div>

        <div className="w-full flex-1 space-y-2">
          {segments.map((seg) => (
            <div
              key={seg.label}
              className="flex items-center gap-2.5 rounded-lg px-2 py-1.5"
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: seg.color }}
              />
              <span className="flex-1 text-[12px] font-medium text-ink">{seg.label}</span>
              <span className="text-[12px] font-semibold tabular-nums text-ink">
                {seg.value}
              </span>
              <span className="w-9 text-right text-[11px] tabular-nums text-faint">
                {total > 0 ? Math.round(seg.frac * 100) : 0}%
              </span>
            </div>
          ))}
        </div>
      </div>

      <div
        className={cn(
          "mt-4 flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[12px] font-medium",
          overdue > 0
            ? "border-amber-200 bg-warn-soft/50 text-warn"
            : "border-line bg-wash/50 text-muted"
        )}
      >
        {overdue > 0 ? (
          <Clock3 className="h-4 w-4 shrink-0" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" />
        )}
        {overdue > 0
          ? `${overdue} pending follow-up${overdue === 1 ? "" : "s"} need attention.`
          : "Nothing overdue. The team is on top of follow-ups."}
      </div>
    </div>
  );
}

function DepartmentBars({
  departments,
}: {
  departments: Array<{ name: string; leads: number; patients: number; color: string }>;
}) {
  if (departments.length === 0) {
    return <p className="py-8 text-center text-[12px] text-muted">No departments to show yet.</p>;
  }
  const max = Math.max(1, ...departments.map((d) => d.leads + d.patients));
  return (
    <div className="space-y-3.5">
      {departments.map((d, i) => {
        const total = d.leads + d.patients;
        return (
          <div key={d.name}>
            <div className="mb-1.5 flex items-center justify-between gap-2 text-[12px]">
              <span className="truncate font-medium text-ink">{d.name}</span>
              <span className="shrink-0 tabular-nums text-muted">
                <span className="font-semibold text-ink">{d.leads}</span> leads ·{" "}
                <span className="font-semibold text-ink">{d.patients}</span> patients
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-wash">
              <div
                className="chart-bar-grow h-full rounded-full"
                style={{
                  width: `${Math.max((total / max) * 100, 6)}%`,
                  background: `linear-gradient(90deg, ${d.color}, ${d.color}99)`,
                  animationDelay: `${i * 70}ms`,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function WeekdayBars({
  weekday,
}: {
  weekday: Array<{ label: string; value: number; isPeak: boolean }>;
}) {
  const max = Math.max(1, ...weekday.map((w) => w.value));
  return (
    <div className="flex items-end justify-between gap-2 sm:gap-3">
      {weekday.map((d, i) => {
        const pct = d.value > 0 ? Math.max((d.value / max) * 100, 10) : 4;
        return (
          <div key={d.label} className="flex flex-1 flex-col items-center justify-end gap-2">
            <span
              className={cn(
                "text-[11px] font-semibold tabular-nums",
                d.isPeak ? "text-primary-deep" : "text-muted"
              )}
            >
              {d.value}
            </span>
            <div className="flex h-32 w-full max-w-[44px] items-end">
              <div
                className={cn(
                  "chart-col-grow w-full rounded-full",
                  d.isPeak
                    ? "bg-gradient-to-t from-primary to-emerald-400 shadow-md shadow-primary/25"
                    : "bg-gradient-to-t from-[#cfe6e1] to-[#e7f3f0]"
                )}
                style={{ height: `${pct}%`, animationDelay: `${i * 60}ms` }}
              />
            </div>
            <span
              className={cn(
                "text-[10.5px] font-semibold",
                d.isPeak ? "text-primary-deep" : "text-faint"
              )}
            >
              {d.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function ReportsSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Skeleton className="h-8 w-64" />
          <Skeleton className="mt-2 h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-10 w-64 rounded-xl" />
      </div>
      <Skeleton className="h-64 w-full rounded-3xl" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[154px] rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Skeleton className="h-80 rounded-2xl lg:col-span-7" />
        <Skeleton className="h-80 rounded-2xl lg:col-span-5" />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Skeleton className="h-80 rounded-2xl lg:col-span-7" />
        <Skeleton className="h-80 rounded-2xl lg:col-span-5" />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- Page */

export default function ReportsPage() {
  const [data, setData] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<RangeKey>("30d");

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await apiGet<ReportsData>("/api/reports");
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load reports");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => (data ? buildReport(data, range) : null), [data, range]);

  if (loading) return <ReportsSkeleton />;

  if (error || !stats) {
    return (
      <Card>
        <EmptyState
          icon={AlertTriangle}
          title="Could not load reports"
          description={error ?? "Please try again."}
          action={
            <Button variant="secondary" onClick={() => void load()}>
              Try again
            </Button>
          }
        />
      </Card>
    );
  }

  const s = stats;
  const isAll = range === "all";
  const leadsNew = s.leadsInRange.filter((l) => l.status === "new").length;
  const activePipeline = s.pipeline.new + s.pipeline.contacted + s.pipeline.qualified;
  const openWork = s.fuPending + s.taskTodo + s.taskDoing;
  const workloadMax = Math.max(1, ...s.workload.map((w) => w.total));

  return (
    <div className="space-y-5 animate-rise-in">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-primary">
            <BarChart3 className="h-4 w-4" /> Analytics
          </div>
          <h1 className="mt-1 font-display text-[28px] font-semibold leading-tight tracking-[-0.01em] text-ink sm:text-[32px]">
            Reports &amp; insights
          </h1>
          <p className="mt-0.5 text-[13px] text-muted">
            A living view of enquiries, conversions and clinic capacity.
          </p>
        </div>
        <div className="inline-flex w-fit rounded-xl border border-line bg-surface p-1 shadow-sm">
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setRange(r.key)}
              aria-pressed={range === r.key}
              className={cn(
                "h-8 rounded-lg px-2.5 text-[12px] font-semibold transition-all sm:px-3",
                range === r.key
                  ? "bg-primary text-white shadow-sm shadow-primary/25"
                  : "text-muted hover:bg-wash hover:text-ink"
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Hero */}
      <section className="relative isolate overflow-hidden rounded-3xl bg-[#0a2e29] px-5 py-6 text-white shadow-[0_24px_60px_-32px_rgba(10,46,41,0.8)] sm:px-8 sm:py-8">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="hero-blob absolute -right-24 -top-28 h-80 w-80 rounded-full bg-[radial-gradient(circle_at_center,#2dd4bf,transparent_65%)] opacity-40" />
          <div
            className="hero-blob absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-[radial-gradient(circle_at_center,#38bdf8,transparent_65%)] opacity-20"
            style={{ animationDelay: "-3s" }}
          />
          <div
            className="absolute inset-0"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)",
              backgroundSize: "28px 28px",
              maskImage: "radial-gradient(ellipse at top left, black, transparent 72%)",
              WebkitMaskImage: "radial-gradient(ellipse at top left, black, transparent 72%)",
            }}
          />
        </div>

        <div className="relative grid grid-cols-1 items-center gap-7 lg:grid-cols-[1.35fr_1fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-teal-100 backdrop-blur">
              <Sparkles className="h-3.5 w-3.5" /> {s.rangeLabel}
            </span>
            <h2 className="mt-4 max-w-xl font-display text-[28px] font-semibold leading-[1.1] tracking-[-0.02em] sm:text-[36px]">
              The pulse of your clinic, in living colour.
            </h2>
            <p className="mt-3 max-w-xl text-[13.5px] leading-relaxed text-teal-50/80">
              {s.insight}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link
                href="/leads"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 text-[12.5px] font-semibold text-[#0a2e29] transition hover:bg-teal-50"
              >
                Explore leads <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/patients"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3.5 text-[12.5px] font-semibold text-white backdrop-blur transition hover:bg-white/20"
              >
                View patients
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/[0.07] p-4 backdrop-blur-md sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-teal-100/80">
                  Lead → patient
                </p>
                <p className="mt-1.5 font-display text-[42px] font-semibold leading-none tabular-nums">
                  {s.conversionRate}%
                </p>
                <p className="mt-2 text-[12px] leading-snug text-teal-50/75">
                  {s.pipeline.converted} converted from {s.leadsInRange.length} enquiries
                </p>
              </div>
              <HeroGauge value={s.conversionRate} />
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3.5">
              <div>
                <p className="text-[10.5px] font-medium uppercase tracking-wide text-teal-100/65">
                  In pipeline
                </p>
                <p className="mt-0.5 font-display text-[20px] font-semibold tabular-nums">
                  {activePipeline}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] font-medium uppercase tracking-wide text-teal-100/65">
                  New patients
                </p>
                <p className="mt-0.5 font-display text-[20px] font-semibold tabular-nums">
                  {s.patientsInRange.length}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] font-medium uppercase tracking-wide text-teal-100/65">
                  Open work
                </p>
                <p className="mt-0.5 font-display text-[20px] font-semibold tabular-nums">
                  {openWork}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Total enquiries"
          value={String(s.leadsInRange.length)}
          hint={
            s.leadDelta !== null
              ? `vs prior period (${s.prevLeads} before)`
              : isAll
              ? `${leadsNew} still new to contact`
              : `${leadsNew} new to contact in this window`
          }
          icon={UserPlus}
          iconClass="bg-primary-soft text-primary-deep"
          blobClass="bg-primary/15"
          topRight={<DeltaChip delta={s.leadDelta} isAll={isAll} sawPrev={s.prevLeads !== null} />}
          visual={<MiniSpark values={s.buckets.map((b) => b.value)} />}
        />
        <MetricCard
          label="New patients"
          value={String(s.patientsInRange.length)}
          hint={`${s.pipeline.converted} converted from leads`}
          icon={Users}
          iconClass="bg-info-soft text-info"
          blobClass="bg-info/15"
          visual={
            <span className="rounded-full bg-info-soft px-2 py-0.5 text-[10.5px] font-semibold text-info">
              {s.leadsInRange.length > 0
                ? `${Math.round((s.patientsInRange.length / s.leadsInRange.length) * 100)}% of leads`
                : "—"}
            </span>
          }
        />
        <MetricCard
          label="Conversion rate"
          value={`${s.conversionRate}%`}
          hint={`${s.pipeline.converted} of ${s.leadsInRange.length} enquiries became patients`}
          icon={Target}
          iconClass="bg-[#efe9fb] text-[#6d4fc4]"
          blobClass="bg-[#8b5cf6]/15"
          visual={<MiniRing value={s.conversionRate} color="#8b5cf6" />}
        />
        <MetricCard
          label="Follow-up completion"
          value={`${s.fuRate}%`}
          hint={`${s.fuDone} done · ${s.fuPending} pending · ${s.fuOverdue} overdue`}
          icon={CalendarClock}
          iconClass="bg-warn-soft text-warn"
          blobClass="bg-warn/15"
          visual={<MiniRing value={s.fuRate} color="#d97706" />}
        />
      </div>

      {/* Inflow + sources */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-7 xl:col-span-8">
          <ChartHeader
            title="Lead inflow"
            subtitle="How enquiries arrived across the selected period"
            right={
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-wash/60 px-2.5 py-1 text-[11px] font-semibold text-muted">
                <span className="h-2 w-2 rounded-full bg-primary" />
                {s.leadsInRange.length} total
              </span>
            }
          />
          <InflowChart key={`${range}-${s.leadsInRange.length}`} points={s.buckets} />
        </Card>

        <Card className="p-5 lg:col-span-5 xl:col-span-4">
          <ChartHeader
            title="Lead sources"
            subtitle="Where enquiries originate"
            right={
              s.topSource ? (
                <span className="hidden shrink-0 rounded-full bg-primary-soft px-2.5 py-1 text-[10.5px] font-semibold text-primary-deep sm:inline-flex">
                  Top: {s.topSource.source}
                </span>
              ) : null
            }
          />
          <SourceDonut
            items={s.sourcePerf.map((src) => ({
              label: src.source,
              value: src.leads,
              color: src.color,
            }))}
          />
        </Card>
      </div>

      {/* Pipeline + follow-up health */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-7">
          <ChartHeader
            title="Lead pipeline"
            subtitle="How enquiries progress from first touch to patient"
            right={
              <span className="hidden shrink-0 rounded-full bg-wash px-2.5 py-1 text-[10.5px] font-semibold text-muted sm:inline-flex">
                {s.leadsInRange.length} leads
              </span>
            }
          />
          <PipelineBars pipeline={s.pipeline} total={s.leadsInRange.length} />
        </Card>

        <Card className="p-5 lg:col-span-5">
          <ChartHeader
            title="Follow-up health"
            subtitle="Completion across follow-ups created in this period"
          />
          <FollowUpHealth
            done={s.fuDone}
            pending={s.fuPending}
            cancelled={s.fuCancelled}
            overdue={s.fuOverdue}
          />
        </Card>
      </div>

      {/* Departments + weekday rhythm */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-5">
          <ChartHeader
            title="Department mix"
            subtitle="Enquiries and patient records by speciality"
          />
          <DepartmentBars departments={s.departments} />
        </Card>

        <Card className="p-5 lg:col-span-7">
          <ChartHeader
            title="Weekly rhythm"
            subtitle="Which weekdays bring the most enquiries"
            right={
              s.peakValue > 0 ? (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-[10.5px] font-semibold text-primary-deep">
                  <Sparkles className="h-3 w-3" /> Peak · {s.peakDay}
                </span>
              ) : null
            }
          />
          <WeekdayBars weekday={s.weekday} />
        </Card>
      </div>

      {/* Source performance + team workload */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-7">
          <ChartHeader
            title="Source performance"
            subtitle="Which channels turn enquiries into patients"
          />
          {s.sourcePerf.length === 0 ? (
            <p className="py-8 text-center text-[12px] text-muted">
              No source activity in this range yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left">
                <thead>
                  <tr className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-faint">
                    <th className="pb-2 pl-1 font-semibold">Source</th>
                    <th className="pb-2 text-right font-semibold">Leads</th>
                    <th className="pb-2 text-right font-semibold">Converted</th>
                    <th className="w-[38%] pb-2 pl-4 font-semibold">Conversion</th>
                  </tr>
                </thead>
                <tbody>
                  {s.sourcePerf.map((src, i) => (
                    <tr key={src.source} className="border-t border-line">
                      <td className="py-2.5 pl-1">
                        <span className="flex items-center gap-2 text-[12.5px] font-medium text-ink">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: src.color }}
                          />
                          {src.source}
                        </span>
                      </td>
                      <td className="py-2.5 text-right text-[12.5px] font-semibold tabular-nums text-ink">
                        {src.leads}
                      </td>
                      <td className="py-2.5 text-right text-[12.5px] tabular-nums text-muted">
                        {src.converted}
                      </td>
                      <td className="py-2.5 pl-4">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-wash">
                            <div
                              className="chart-bar-grow h-full rounded-full"
                              style={{
                                width: `${src.rate}%`,
                                background: `linear-gradient(90deg, ${src.color}, ${src.color}aa)`,
                                animationDelay: `${i * 60}ms`,
                              }}
                            />
                          </div>
                          <span className="w-9 text-right text-[11.5px] font-semibold tabular-nums text-muted">
                            {src.rate}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="p-5 lg:col-span-5">
          <ChartHeader
            title="Team workload"
            subtitle={`${openWork} open item${openWork === 1 ? "" : "s"} across the team right now`}
          />
          <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-primary" /> Pending follow-ups
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-violet-500" /> Open tasks
            </span>
          </div>
          <div className="space-y-3.5">
            {s.workload.map((w) => (
              <div key={w.staff.id}>
                <div className="mb-1.5 flex items-center gap-2.5">
                  <Avatar name={w.staff.name} size="xs" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-semibold text-ink">
                      {w.staff.name}
                    </p>
                    <p className="text-[10.5px] text-faint">{w.staff.role}</p>
                  </div>
                  <span className="text-[11.5px] font-semibold tabular-nums text-ink">
                    {w.total}
                  </span>
                </div>
                <div className="flex h-2.5 overflow-hidden rounded-full bg-wash">
                  {w.followups > 0 ? (
                    <div
                      className="chart-bar-grow h-full bg-gradient-to-r from-primary to-emerald-400"
                      style={{ width: `${(w.followups / workloadMax) * 100}%` }}
                    />
                  ) : null}
                  {w.tasks > 0 ? (
                    <div
                      className="chart-bar-grow h-full bg-gradient-to-r from-violet-500 to-fuchsia-400"
                      style={{ width: `${(w.tasks / workloadMax) * 100}%` }}
                    />
                  ) : null}
                </div>
                <p className="mt-1 text-[10.5px] text-faint">
                  {w.followups} follow-up{w.followups === 1 ? "" : "s"} · {w.tasks} task
                  {w.tasks === 1 ? "" : "s"}
                </p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
