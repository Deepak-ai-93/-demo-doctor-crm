"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  ListChecks,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import { apiGet, apiSend } from "@/lib/api";
import type { ActivityItem, DashboardData, LeadStatus } from "@/lib/types";
import { LEAD_STATUS_LABELS } from "@/lib/types";
import { cn, dueRelativeLabel, formatTime, timeAgo } from "@/lib/utils";
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  PRIORITY_TONE,
  Skeleton,
  StatusPill,
} from "@/components/ui";
import { useToast } from "@/components/toast";

const ENTITY_ICON: Record<ActivityItem["entity_type"], LucideIcon> = {
  lead: UserPlus,
  patient: Users,
  follow_up: CalendarClock,
  task: ListChecks,
};

const ACTION_VERB: Record<string, string> = {
  created: "added",
  updated: "updated",
  converted: "converted to a patient",
  completed: "marked as complete",
  deleted: "deleted",
  imported: "imported from CSV",
};

const ENTITY_LABEL: Record<ActivityItem["entity_type"], string> = {
  lead: "lead",
  patient: "patient",
  follow_up: "follow-up",
  task: "task",
};

const PIPELINE_ORDER: LeadStatus[] = ["new", "contacted", "qualified", "converted", "lost"];
const PIPELINE_BAR: Record<LeadStatus, string> = {
  new: "bg-slate-400",
  contacted: "bg-info",
  qualified: "bg-ok",
  converted: "bg-primary",
  lost: "bg-danger/70",
};

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function KpiCard({
  href,
  label,
  value,
  note,
  noteDanger,
  icon: Icon,
  tint,
}: {
  href: string;
  label: string;
  value: number;
  note: string;
  noteDanger?: boolean;
  icon: LucideIcon;
  tint: string;
}) {
  return (
    <Link
      href={href}
      className="group rounded-2xl border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(18,38,34,0.04)] transition-all hover:-translate-y-0.5 hover:border-line-strong hover:shadow-md hover:shadow-ink/5"
    >
      <div className="flex items-start justify-between">
        <span className={cn("inline-flex h-10 w-10 items-center justify-center rounded-xl", tint)}>
          <Icon className="h-[19px] w-[19px]" strokeWidth={2} />
        </span>
        <ArrowRight className="h-4 w-4 text-faint opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
      </div>
      <p className="mt-4 text-[12px] font-medium text-muted">{label}</p>
      <p className="mt-0.5 font-display text-[32px] font-semibold leading-none tabular-nums text-ink">
        {value}
      </p>
      <p
        className={cn(
          "mt-2.5 flex items-center gap-1 text-[11.5px] font-medium",
          noteDanger ? "text-danger" : "text-muted"
        )}
      >
        {noteDanger ? <AlertTriangle className="h-3.5 w-3.5" /> : null}
        {note}
      </p>
    </Link>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <div>
        <Skeleton className="h-8 w-72" />
        <Skeleton className="mt-2 h-4 w-96 max-w-full" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[152px] rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Skeleton className="h-80 rounded-2xl lg:col-span-7" />
        <Skeleton className="h-80 rounded-2xl lg:col-span-5" />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Skeleton className="h-72 rounded-2xl lg:col-span-7" />
        <Skeleton className="h-72 rounded-2xl lg:col-span-5" />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { toast } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await apiGet<DashboardData>("/api/dashboard");
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function completeFollowUp(id: number, title: string) {
    setBusyId(`f-${id}`);
    try {
      await apiSend(`/api/follow-ups/${id}`, "PATCH", { status: "done" });
      toast(`"${title}" marked as done`);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not update follow-up", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function completeTask(id: number, title: string) {
    setBusyId(`t-${id}`);
    try {
      await apiSend(`/api/tasks/${id}`, "PATCH", { status: "done" });
      toast(`Task "${title}" completed`);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not update task", "error");
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <DashboardSkeleton />;

  if (error || !data) {
    return (
      <Card>
        <EmptyState
          icon={AlertTriangle}
          title="Could not load the dashboard"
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

  const pipelineTotal = Math.max(
    1,
    PIPELINE_ORDER.reduce((sum, key) => sum + data.lead_pipeline[key], 0)
  );

  return (
    <div className="space-y-5 animate-rise-in">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-[26px] font-semibold leading-tight tracking-[-0.01em] text-ink sm:text-[30px]">
          {greeting()}, Dr. Anjali
        </h1>
        <p className="text-[13px] text-muted">
          Here is what needs your attention at the clinic today.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          href="/leads"
          label="Total leads"
          value={data.leads_total}
          note={`${data.leads_new} new to contact`}
          icon={UserPlus}
          tint="bg-primary-soft text-primary-deep"
        />
        <KpiCard
          href="/patients"
          label="Patients"
          value={data.patients_total}
          note="Active patient records"
          icon={Users}
          tint="bg-info-soft text-info"
        />
        <KpiCard
          href="/follow-ups"
          label="Follow-ups today"
          value={data.followups_today}
          note={
            data.followups_overdue > 0
              ? `${data.followups_overdue} overdue â€” needs attention`
              : "Nothing overdue"
          }
          noteDanger={data.followups_overdue > 0}
          icon={CalendarClock}
          tint="bg-warn-soft text-warn"
        />
        <KpiCard
          href="/tasks"
          label="Open tasks"
          value={data.tasks_open}
          note={
            data.tasks_overdue > 0
              ? `${data.tasks_overdue} past due`
              : "All on schedule"
          }
          noteDanger={data.tasks_overdue > 0}
          icon={ListChecks}
          tint="bg-[#efe9fb] text-[#6d4fc4]"
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-[17px] font-semibold text-ink">
                Today&apos;s follow-ups
              </h2>
              {data.followups_overdue > 0 ? (
                <StatusPill tone="danger">{data.followups_overdue} overdue</StatusPill>
              ) : null}
            </div>
            <Link
              href="/follow-ups"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-deep"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {data.followups.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="No follow-ups due today"
              description="Your day is clear. Schedule one when you next speak to a patient or lead."
              action={
                <Link
                  href="/follow-ups"
                  className="inline-flex h-9 items-center rounded-lg border border-line-strong bg-surface px-3.5 text-[13px] font-medium text-ink hover:bg-wash"
                >
                  Open follow-ups
                </Link>
              }
            />
          ) : (
            <ul>
              {data.followups.map((f) => {
                const name = f.patient_name ?? f.lead_name ?? "Unknown";
                return (
                  <li
                    key={f.id}
                    className="group flex items-center gap-3 border-b border-line px-5 py-3 last:border-b-0 hover:bg-wash/50"
                  >
                    <Avatar name={name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{f.title}</p>
                      <p className="truncate text-[11.5px] text-muted">
                        {f.patient_id ? (
                          <Link href={`/patients/${f.patient_id}`} className="hover:text-primary hover:underline">
                            {name}
                          </Link>
                        ) : (
                          name
                        )}
                        {f.assignee_name ? ` Â· ${f.assignee_name}` : ""}
                      </p>
                    </div>
                    <div className="hidden text-right sm:block">
                      <p
                        className={cn(
                          "text-[11.5px] font-medium",
                          f.is_overdue ? "text-danger" : "text-muted"
                        )}
                      >
                        {f.is_overdue ? dueRelativeLabel(f.due_at, true) : formatTime(f.due_at)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={f.is_overdue ? "primary" : "secondary"}
                      icon={Check}
                      loading={busyId === `f-${f.id}`}
                      onClick={() => void completeFollowUp(f.id, f.title)}
                    >
                      Done
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-5">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-[17px] font-semibold text-ink">Open tasks</h2>
              {data.tasks_overdue > 0 ? (
                <StatusPill tone="danger">{data.tasks_overdue} overdue</StatusPill>
              ) : null}
            </div>
            <Link
              href="/tasks"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-deep"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {data.tasks.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title="No open tasks"
              description="Everything assigned to the team is complete."
              action={
                <Link
                  href="/tasks"
                  className="inline-flex h-9 items-center rounded-lg border border-line-strong bg-surface px-3.5 text-[13px] font-medium text-ink hover:bg-wash"
                >
                  Open tasks
                </Link>
              }
            />
          ) : (
            <ul>
              {data.tasks.map((t) => {
                const related = t.patient_name ?? t.lead_name;
                return (
                  <li
                    key={t.id}
                    className="flex items-start gap-3 border-b border-line px-5 py-3 last:border-b-0 hover:bg-wash/50"
                  >
                    <button
                      type="button"
                      aria-label={`Complete task ${t.title}`}
                      onClick={() => void completeTask(t.id, t.title)}
                      disabled={busyId === `t-${t.id}`}
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong text-transparent transition-colors hover:border-primary hover:bg-primary-soft hover:text-primary disabled:opacity-50"
                    >
                      <Check className="h-3 w-3" strokeWidth={3} />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{t.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <StatusPill tone={PRIORITY_TONE[t.priority]}>{t.priority}</StatusPill>
                        {related ? (
                          <span className="text-[11.5px] text-muted">
                            {t.patient_id ? (
                              <Link
                                href={`/patients/${t.patient_id}`}
                                className="hover:text-primary hover:underline"
                              >
                                {related}
                              </Link>
                            ) : (
                              related
                            )}
                          </span>
                        ) : null}
                        {t.due_at ? (
                          <span
                            className={cn(
                              "text-[11.5px]",
                              t.is_overdue ? "font-semibold text-danger" : "text-muted"
                            )}
                          >
                            Â· {t.is_overdue ? dueRelativeLabel(t.due_at, true) : dueRelativeLabel(t.due_at)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    {t.assignee_name ? (
                      <Avatar name={t.assignee_name} size="xs" className="mt-0.5" />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <div className="border-b border-line px-5 py-3.5">
            <h2 className="font-display text-[17px] font-semibold text-ink">Recent activity</h2>
          </div>
          {data.recent_activity.length === 0 ? (
            <EmptyState icon={ListChecks} title="No activity yet" description="Actions you take will show up here." />
          ) : (
            <ul className="px-5 py-2">
              {data.recent_activity.map((a, i) => {
                const Icon = ENTITY_ICON[a.entity_type] ?? ListChecks;
                return (
                  <li key={a.id} className="flex gap-3 py-2.5">
                    <div className="relative flex flex-col items-center">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-wash text-muted">
                        <Icon className="h-4 w-4" strokeWidth={1.9} />
                      </span>
                      {i < data.recent_activity.length - 1 ? (
                        <span className="mt-1 w-px flex-1 bg-line" />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1 pt-1">
                      <p className="text-[12.5px] text-muted">
                        <span className="font-semibold text-ink">{a.subject || ENTITY_LABEL[a.entity_type]}</span>{" "}
                        {ACTION_VERB[a.action] ?? a.action}{" "}
                        <span className="text-faint">Â· {ENTITY_LABEL[a.entity_type]}</span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-faint">{timeAgo(a.created_at)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-5">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 className="font-display text-[17px] font-semibold text-ink">Lead pipeline</h2>
            <Link
              href="/leads"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-deep"
            >
              Open leads <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="space-y-4 px-5 py-4">
            {PIPELINE_ORDER.map((key) => {
              const count = data.lead_pipeline[key];
              const pct = Math.round((count / pipelineTotal) * 100);
              return (
                <div key={key}>
                  <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
                    <span className="font-medium text-ink">{LEAD_STATUS_LABELS[key]}</span>
                    <span className="tabular-nums text-muted">{count}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-wash">
                    <div
                      className={cn("h-full rounded-full transition-all", PIPELINE_BAR[key])}
                      style={{ width: `${Math.max(pct, count > 0 ? 6 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
