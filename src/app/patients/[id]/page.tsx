"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Activity as ActivityIcon,
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Check,
  ListChecks,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Trash2,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import { apiGet, apiSend } from "@/lib/api";
import {
  TASK_STATUS_LABELS,
  type ActivityItem,
  type FollowUp,
  type PatientDetail,
  type Priority,
  type Staff,
  type Task,
  type TaskStatus,
} from "@/lib/types";
import {
  ageFromDob,
  cn,
  dueRelativeLabel,
  formatDate,
  localInputToIso,
  timeAgo,
  toLocalInput,
} from "@/lib/utils";
import {
  Avatar,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  FOLLOWUP_TONE,
  IconButton,
  Input,
  PRIORITY_TONE,
  Select,
  Skeleton,
  StatusPill,
  TASK_TONE,
  TONE_PILL,
} from "@/components/ui";
import { PatientFormModal } from "@/components/patient-form-modal";
import { useToast } from "@/components/toast";

type Tab = "overview" | "follow-ups" | "tasks" | "activity";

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

function defaultDueLocal() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  return toLocalInput(d.toISOString());
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line py-2.5 last:border-b-0">
      <span className="shrink-0 text-[12px] text-muted">{label}</span>
      <span className="text-right text-[12.5px] font-medium text-ink">{value || "—"}</span>
    </div>
  );
}

export default function PatientDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const id = Number(params.id);

  const [detail, setDetail] = useState<PatientDetail | null>(null);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("overview");

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [fuTitle, setFuTitle] = useState("");
  const [fuDue, setFuDue] = useState(defaultDueLocal());
  const [fuAssignee, setFuAssignee] = useState("");
  const [fuSaving, setFuSaving] = useState(false);

  const [tTitle, setTTitle] = useState("");
  const [tPriority, setTPriority] = useState<Priority>("medium");
  const [tAssignee, setTAssignee] = useState("");
  const [tDue, setTDue] = useState(defaultDueLocal());
  const [tSaving, setTSaving] = useState(false);

  const [removeTarget, setRemoveTarget] = useState<{
    kind: "follow-up" | "task";
    id: number;
    label: string;
  } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [busyTask, setBusyTask] = useState<number | null>(null);
  const [busyFollowUp, setBusyFollowUp] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const data = await apiGet<PatientDetail>(`/api/patients/${id}`);
      setDetail(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load patient");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!Number.isInteger(id) || id <= 0) {
      setError("Patient not found");
      setLoading(false);
      return;
    }
    void load();
    apiGet<Staff[]>("/api/staff")
      .then(setStaff)
      .catch(() => undefined);
  }, [id, load]);

  async function addFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!fuTitle.trim()) {
      toast("Add a title for the follow-up", "error");
      return;
    }
    setFuSaving(true);
    try {
      await apiSend("/api/follow-ups", "POST", {
        title: fuTitle,
        due_at: localInputToIso(fuDue),
        patient_id: id,
        assigned_to: fuAssignee ? Number(fuAssignee) : null,
      });
      toast("Follow-up scheduled");
      setFuTitle("");
      setFuDue(defaultDueLocal());
      setFuAssignee("");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not schedule follow-up", "error");
    } finally {
      setFuSaving(false);
    }
  }

  async function completeFollowUp(f: FollowUp) {
    setBusyFollowUp(f.id);
    try {
      await apiSend(`/api/follow-ups/${f.id}`, "PATCH", { status: "done" });
      toast("Follow-up marked as done");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update follow-up", "error");
    } finally {
      setBusyFollowUp(null);
    }
  }

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!tTitle.trim()) {
      toast("Add a title for the task", "error");
      return;
    }
    setTSaving(true);
    try {
      await apiSend("/api/tasks", "POST", {
        title: tTitle,
        priority: tPriority,
        status: "todo",
        patient_id: id,
        due_at: tDue ? localInputToIso(tDue) : null,
        assigned_to: tAssignee ? Number(tAssignee) : null,
      });
      toast("Task assigned");
      setTTitle("");
      setTPriority("medium");
      setTAssignee("");
      setTDue(defaultDueLocal());
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not create task", "error");
    } finally {
      setTSaving(false);
    }
  }

  async function changeTaskStatus(t: Task, status: TaskStatus) {
    setBusyTask(t.id);
    try {
      await apiSend(`/api/tasks/${t.id}`, "PATCH", { status });
      toast(status === "done" ? `Task "${t.title}" completed` : `Task moved to ${TASK_STATUS_LABELS[status].toLowerCase()}`);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update task", "error");
    } finally {
      setBusyTask(null);
    }
  }

  async function confirmRemove() {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      const path =
        removeTarget.kind === "follow-up"
          ? `/api/follow-ups/${removeTarget.id}`
          : `/api/tasks/${removeTarget.id}`;
      await apiSend(path, "DELETE");
      toast(`${removeTarget.kind === "follow-up" ? "Follow-up" : "Task"} deleted`);
      setRemoveTarget(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not delete item", "error");
    } finally {
      setRemoving(false);
    }
  }

  async function confirmDeletePatient() {
    setDeleting(true);
    try {
      await apiSend(`/api/patients/${id}`, "DELETE");
      toast("Patient deleted");
      router.push("/patients");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not delete patient", "error");
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-4 w-28" />
        <div className="flex items-center gap-4">
          <Skeleton className="h-16 w-16 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-4 w-72" />
          </div>
        </div>
        <Skeleton className="h-10 w-full max-w-md" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Skeleton className="h-56 rounded-2xl" />
          <Skeleton className="h-56 rounded-2xl" />
          <Skeleton className="h-56 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <Card>
        <EmptyState
          icon={AlertTriangle}
          title="Patient not found"
          description={error ?? "This patient record may have been removed."}
          action={
            <Link
              href="/patients"
              className="inline-flex h-9 items-center rounded-lg border border-line-strong bg-surface px-3.5 text-[13px] font-medium text-ink hover:bg-wash"
            >
              Back to patients
            </Link>
          }
        />
      </Card>
    );
  }

  const p = detail.patient;
  const age = ageFromDob(p.dob);
  const pendingFollowUps = detail.follow_ups.filter((f) => f.status === "pending");
  const openTasks = detail.tasks.filter((t) => t.status !== "done");

  const tabs: Array<{ id: Tab; label: string; count?: number }> = [
    { id: "overview", label: "Overview" },
    { id: "follow-ups", label: "Follow-ups", count: pendingFollowUps.length },
    { id: "tasks", label: "Tasks", count: openTasks.length },
    { id: "activity", label: "Activity" },
  ];

  return (
    <div className="animate-rise-in">
      <Link
        href="/patients"
        className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted transition-colors hover:text-primary"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All patients
      </Link>

      <div className="mt-3 mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <Avatar name={p.name} size="xl" />
          <div className="min-w-0">
            <h1 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.01em] text-ink sm:text-[32px]">
              {p.name}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted">
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3.5 w-3.5" /> {p.phone}
              </span>
              {p.whatsapp ? (
                <span className="inline-flex items-center gap-1">
                  <MessageCircle className="h-3.5 w-3.5 text-primary" /> WhatsApp {p.whatsapp}
                </span>
              ) : null}
              {p.email ? (
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5" /> {p.email}
                </span>
              ) : null}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {p.department ? <StatusPill tone="teal">{p.department}</StatusPill> : null}
              {p.gender ? <StatusPill tone="neutral">{p.gender}</StatusPill> : null}
              {age !== null ? <StatusPill tone="neutral">{age} yrs</StatusPill> : null}
              {p.blood_group ? <StatusPill tone="danger">{p.blood_group}</StatusPill> : null}
              {p.primary_doctor_name ? (
                <StatusPill tone="teal">{p.primary_doctor_name}</StatusPill>
              ) : (
                <StatusPill tone="neutral">No doctor assigned</StatusPill>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:pt-1">
          <Button variant="secondary" icon={Pencil} onClick={() => setEditOpen(true)}>
            Edit
          </Button>
          <Button variant="ghost" icon={Trash2} onClick={() => setDeleteOpen(true)} className="text-danger hover:bg-danger-soft hover:text-danger">
            Delete
          </Button>
        </div>
      </div>

      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "-mb-px inline-flex items-center gap-1.5 whitespace-nowrap rounded-t-lg border-b-2 px-3.5 py-2.5 text-[13px] font-medium transition-colors",
                active
                  ? "border-primary text-primary-deep"
                  : "border-transparent text-muted hover:text-ink"
              )}
            >
              {t.label}
              {typeof t.count === "number" && t.count > 0 ? (
                <span className="rounded-full bg-wash px-1.5 py-px text-[10.5px] font-semibold tabular-nums text-muted">
                  {t.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {tab === "overview" ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Card className="p-5">
            <h2 className="mb-2 font-display text-[16px] font-semibold text-ink">Contact</h2>
            <div>
              <InfoRow
                label="Phone"
                value={
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-faint" /> {p.phone}
                  </span>
                }
              />
              <InfoRow
                label="WhatsApp"
                value={
                  p.whatsapp ? (
                    <span className="inline-flex items-center gap-1.5">
                      <MessageCircle className="h-3.5 w-3.5 text-primary" /> {p.whatsapp}
                    </span>
                  ) : (
                    "—"
                  )
                }
              />
              <InfoRow
                label="Email"
                value={
                  p.email ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-faint" /> {p.email}
                    </span>
                  ) : (
                    "—"
                  )
                }
              />
              <InfoRow label="Department" value={p.department ?? "—"} />
              <InfoRow
                label="Address"
                value={
                  p.address ? (
                    <span className="inline-flex items-start gap-1.5">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" /> {p.address}
                    </span>
                  ) : (
                    "—"
                  )
                }
              />
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="mb-2 font-display text-[16px] font-semibold text-ink">Personal</h2>
            <div>
              <InfoRow label="Date of birth" value={p.dob ? formatDate(p.dob) : "—"} />
              <InfoRow label="Age" value={age !== null ? `${age} years` : "—"} />
              <InfoRow label="Gender" value={p.gender ?? "—"} />
              <InfoRow label="Blood group" value={p.blood_group ?? "—"} />
              <InfoRow label="Patient since" value={formatDate(p.created_at)} />
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="mb-2 font-display text-[16px] font-semibold text-ink">Care team</h2>
            <div>
              <InfoRow
                label="Primary doctor"
                value={p.primary_doctor_name ?? "Not assigned"}
              />
              <InfoRow
                label="Open follow-ups"
                value={`${pendingFollowUps.length} pending`}
              />
              <InfoRow label="Open tasks" value={`${openTasks.length} open`} />
              <InfoRow
                label="Source"
                value={p.source_lead_id ? "Converted from lead" : "Added directly"}
              />
            </div>
          </Card>

          <Card className="p-5 lg:col-span-3">
            <h2 className="mb-2 font-display text-[16px] font-semibold text-ink">Medical notes</h2>
            {p.medical_notes ? (
              <p className="whitespace-pre-line text-[13px] leading-relaxed text-ink">
                {p.medical_notes}
              </p>
            ) : (
              <p className="text-[13px] text-muted">
                No medical notes yet. Use Edit to add conditions, allergies, or treatment plans.
              </p>
            )}
          </Card>
        </div>
      ) : null}

      {tab === "follow-ups" ? (
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="mb-3 font-display text-[16px] font-semibold text-ink">Schedule a follow-up</h2>
            <form onSubmit={addFollowUp} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
              <Field label="What needs to happen?" className="sm:col-span-4">
                <Input
                  value={fuTitle}
                  onChange={(e) => setFuTitle(e.target.value)}
                  placeholder="e.g. Review blood test report"
                />
              </Field>
              <Field label="Due date and time">
                <Input type="datetime-local" value={fuDue} onChange={(e) => setFuDue(e.target.value)} />
              </Field>
              <Field label="Assign to">
                <Select value={fuAssignee} onChange={(e) => setFuAssignee(e.target.value)}>
                  <option value="">Unassigned</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="flex items-end sm:col-span-2 sm:justify-end">
                <Button type="submit" icon={Plus} loading={fuSaving} className="w-full sm:w-auto">
                  Schedule follow-up
                </Button>
              </div>
            </form>
          </Card>

          <Card>
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <h2 className="font-display text-[16px] font-semibold text-ink">Follow-up history</h2>
              <span className="text-[12px] text-muted">{detail.follow_ups.length} total</span>
            </div>
            {detail.follow_ups.length === 0 ? (
              <EmptyState
                icon={CalendarClock}
                title="No follow-ups yet"
                description="Schedule the next check-in with this patient above."
              />
            ) : (
              <ul>
                {detail.follow_ups.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 border-b border-line px-5 py-3 last:border-b-0 hover:bg-wash/40">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{f.title}</p>
                      <p className={cn("text-[11.5px]", f.is_overdue ? "font-medium text-danger" : "text-muted")}>
                        {dueRelativeLabel(f.due_at, f.is_overdue)}
                        {f.assignee_name ? ` · ${f.assignee_name}` : ""}
                      </p>
                    </div>
                    <StatusPill tone={f.status === "pending" && f.is_overdue ? "danger" : FOLLOWUP_TONE[f.status]}>
                      {f.status === "pending" && f.is_overdue ? "overdue" : f.status}
                    </StatusPill>
                    {f.status === "pending" ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={Check}
                        loading={busyFollowUp === f.id}
                        onClick={() => void completeFollowUp(f)}
                      >
                        Done
                      </Button>
                    ) : null}
                    <IconButton
                      icon={Trash2}
                      label="Delete follow-up"
                      tone="danger"
                      onClick={() => setRemoveTarget({ kind: "follow-up", id: f.id, label: f.title })}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : null}

      {tab === "tasks" ? (
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="mb-3 font-display text-[16px] font-semibold text-ink">Assign a task</h2>
            <form onSubmit={addTask} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <Field label="Task" className="sm:col-span-4">
                <Input
                  value={tTitle}
                  onChange={(e) => setTTitle(e.target.value)}
                  placeholder="e.g. Share diet chart"
                />
              </Field>
              <Field label="Priority">
                <Select value={tPriority} onChange={(e) => setTPriority(e.target.value as Priority)}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </Select>
              </Field>
              <Field label="Assign to">
                <Select value={tAssignee} onChange={(e) => setTAssignee(e.target.value)}>
                  <option value="">Unassigned</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Due date and time">
                <Input type="datetime-local" value={tDue} onChange={(e) => setTDue(e.target.value)} />
              </Field>
              <div className="flex items-end">
                <Button type="submit" icon={Plus} loading={tSaving} className="w-full">
                  Assign task
                </Button>
              </div>
            </form>
          </Card>

          <Card>
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <h2 className="font-display text-[16px] font-semibold text-ink">Patient tasks</h2>
              <span className="text-[12px] text-muted">
                {openTasks.length} open · {detail.tasks.length} total
              </span>
            </div>
            {detail.tasks.length === 0 ? (
              <EmptyState
                icon={ListChecks}
                title="No tasks for this patient"
                description="Assign a task to the front desk or nursing team above."
              />
            ) : (
              <ul>
                {detail.tasks.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3 last:border-b-0 hover:bg-wash/40">
                    <div className="min-w-0 flex-1 basis-48">
                      <p className={cn("truncate text-[13px] font-semibold", t.status === "done" ? "text-muted line-through" : "text-ink")}>
                        {t.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <StatusPill tone={PRIORITY_TONE[t.priority]}>{t.priority}</StatusPill>
                        {t.assignee_name ? (
                          <span className="inline-flex items-center gap-1 text-[11.5px] text-muted">
                            <Avatar name={t.assignee_name} size="xs" /> {t.assignee_name}
                          </span>
                        ) : (
                          <span className="text-[11.5px] text-faint">Unassigned</span>
                        )}
                        {t.due_at ? (
                          <span className={cn("text-[11.5px]", t.is_overdue ? "font-semibold text-danger" : "text-muted")}>
                            · {dueRelativeLabel(t.due_at, t.is_overdue)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <select
                      aria-label={`Status for ${t.title}`}
                      value={t.status}
                      disabled={busyTask === t.id}
                      onChange={(e) => void changeTaskStatus(t, e.target.value as TaskStatus)}
                      className={cn(
                        "h-7 rounded-full border px-2.5 text-[11px] font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30",
                        TONE_PILL[TASK_TONE[t.status]]
                      )}
                    >
                      {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((s) => (
                        <option key={s} value={s}>
                          {TASK_STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                    <IconButton
                      icon={Trash2}
                      label="Delete task"
                      tone="danger"
                      onClick={() => setRemoveTarget({ kind: "task", id: t.id, label: t.title })}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : null}

      {tab === "activity" ? (
        <Card>
          <div className="border-b border-line px-5 py-3.5">
            <h2 className="font-display text-[16px] font-semibold text-ink">Patient activity</h2>
          </div>
          {detail.activity.length === 0 ? (
            <EmptyState
              icon={ActivityIcon}
              title="No activity yet"
              description="Updates to this patient record will appear here."
            />
          ) : (
            <ul className="px-5 py-2">
              {detail.activity.map((a, i) => {
                const Icon = ENTITY_ICON[a.entity_type] ?? ActivityIcon;
                return (
                  <li key={a.id} className="flex gap-3 py-2.5">
                    <div className="relative flex flex-col items-center">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-wash text-muted">
                        <Icon className="h-4 w-4" strokeWidth={1.9} />
                      </span>
                      {i < detail.activity.length - 1 ? (
                        <span className="mt-1 w-px flex-1 bg-line" />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1 pt-1">
                      <p className="text-[12.5px] text-muted">
                        <span className="font-semibold text-ink">{a.subject || p.name}</span>{" "}
                        {ACTION_VERB[a.action] ?? a.action}
                      </p>
                      <p className="mt-0.5 text-[11px] text-faint">{timeAgo(a.created_at)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      ) : null}

      <PatientFormModal
        open={editOpen}
        patient={p}
        staff={staff}
        onClose={() => setEditOpen(false)}
        onSaved={async (saved) => {
          toast(`Patient ${saved.name} updated`);
          setEditOpen(false);
          await load();
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Delete patient?"
        message={`${p.name} and their follow-ups will be permanently removed. Linked tasks stay in the task list without a patient.`}
        confirmLabel="Delete patient"
        loading={deleting}
        onConfirm={() => void confirmDeletePatient()}
        onClose={() => setDeleteOpen(false)}
      />

      <ConfirmDialog
        open={removeTarget !== null}
        title={removeTarget?.kind === "follow-up" ? "Delete follow-up?" : "Delete task?"}
        message={`"${removeTarget?.label ?? ""}" will be removed permanently.`}
        confirmLabel="Delete"
        loading={removing}
        onConfirm={() => void confirmRemove()}
        onClose={() => setRemoveTarget(null)}
      />
    </div>
  );
}
