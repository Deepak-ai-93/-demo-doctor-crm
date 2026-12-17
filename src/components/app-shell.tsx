"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarClock,
  HeartPulse,
  LayoutDashboard,
  ListChecks,
  Menu,
  RotateCcw,
  Users,
  UserPlus,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn, todayLabel } from "@/lib/utils";
import { Avatar } from "@/components/ui";

const NAV: Array<{ href: string; label: string; icon: LucideIcon }> = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/leads", label: "Leads", icon: UserPlus },
  { href: "/patients", label: "Patients", icon: Users },
  { href: "/follow-ups", label: "Follow-ups", icon: CalendarClock },
  { href: "/tasks", label: "Tasks", icon: ListChecks },
  { href: "/reports", label: "Reports", icon: BarChart3 },
];

function pageTitle(pathname: string) {
  if (pathname === "/") return "Dashboard";
  if (pathname.startsWith("/leads")) return "Leads";
  if (pathname.startsWith("/patients/")) return "Patient record";
  if (pathname.startsWith("/patients")) return "Patients";
  if (pathname.startsWith("/follow-ups")) return "Follow-ups";
  if (pathname.startsWith("/tasks")) return "Tasks";
  if (pathname.startsWith("/reports")) return "Reports";
  return "Topclues CRM";
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarContent({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  const [resetting, setResetting] = useState(false);

  async function resetDemo() {
    setResetting(true);
    try {
      const res = await fetch("/api/demo/reset", { method: "POST" });
      if (!res.ok) throw new Error("Reset failed");
      window.location.reload();
    } catch {
      setResetting(false);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <Link href="/" onClick={onNavigate} className="flex items-center gap-2.5 px-1 py-1">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white shadow-sm shadow-primary/30">
          <HeartPulse className="h-5 w-5" strokeWidth={2} />
        </span>
        <span>
          <span className="block font-display text-[19px] font-semibold leading-tight tracking-[-0.01em] text-ink">
            Topclues
          </span>
          <span className="block text-[11px] font-medium text-muted">CRM</span>
        </span>
      </Link>

      <p className="mt-7 mb-2 px-3 text-[11px] font-medium text-faint">Workspace</p>
      <nav className="flex flex-col gap-1">
        {NAV.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-10 items-center gap-3 rounded-lg px-3 text-[13.5px] transition-colors",
                active
                  ? "bg-primary-soft font-semibold text-primary-deep"
                  : "font-medium text-muted hover:bg-wash hover:text-ink"
              )}
            >
              <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.1 : 1.9} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-8 rounded-xl border border-dashed border-line-strong bg-wash/60 p-3.5">
        <p className="text-[12px] font-semibold text-ink">Demo workspace</p>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
          Sample clinic data is stored in SQLite.
        </p>
        <button
          type="button"
          onClick={resetDemo}
          disabled={resetting}
          className="mt-2.5 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-primary transition-colors hover:text-primary-deep disabled:opacity-60"
        >
          <RotateCcw className={cn("h-3.5 w-3.5", resetting && "animate-spin")} />
          {resetting ? "Resetting..." : "Reset sample data"}
        </button>
      </div>

      <div className="mt-auto flex items-center gap-2.5 border-t border-line pt-4">
        <Avatar name="Anjali Deshmukh" size="sm" />
        <div className="min-w-0">
          <p className="truncate text-[12.5px] font-semibold text-ink">Dr. Anjali Deshmukh</p>
          <p className="truncate text-[11px] text-muted">General Physician</p>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="min-h-screen bg-paper">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-line bg-surface px-4 py-5 md:flex">
        <SidebarContent pathname={pathname} />
      </aside>

      {/* Mobile drawer */}
      {open ? (
        <div
          className="fixed inset-0 z-50 flex bg-ink/35 backdrop-blur-[2px] animate-fade-in md:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <aside className="flex h-full w-72 max-w-[85vw] flex-col border-r border-line bg-surface px-4 py-5 shadow-2xl">
            <div className="mb-1 flex justify-end">
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close navigation"
                className="rounded-lg p-1.5 text-muted hover:bg-wash hover:text-ink"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <SidebarContent pathname={pathname} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      ) : null}

      <div className="md:pl-64">
        <header className="sticky top-0 z-30 border-b border-line/80 bg-paper/85 backdrop-blur">
          <div className="mx-auto flex h-14 w-full max-w-[1280px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Open navigation"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line-strong bg-surface text-ink md:hidden"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <span className="text-[13px] font-medium text-muted">{pageTitle(pathname)}</span>
            <div className="ml-auto flex items-center gap-3">
              <span className="hidden items-center gap-1.5 text-[12px] text-muted sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-ok" />
                Demo data · SQLite
              </span>
              <span className="hidden rounded-full border border-line bg-surface px-3 py-1 text-[11.5px] font-medium text-muted lg:inline">
                {todayLabel()}
              </span>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
