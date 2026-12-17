"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  ChevronDown,
  ChevronRight,
  LayoutGrid,
  List,
  ListChecks,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { apiGet, apiSend } from "@/lib/api";
import {
  PRIORITIES,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  type Lead,
  type Patient,
  type Priority,
  type Staff,
  type Task,
  type TaskStatus,
} from "@/lib/types";
import { cn, dueRelativeLabel, localInputToIso, toLocalInput } from "@/lib/utils";
import {
  Avatar,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  FilterPills,
  IconButton,
  Input,
  Modal,
  PageHeader,
  PRIORITY_TONE,
  Select,
  Skeleton,
  StatusPill,
  TASK_TONE,
  TONE_PILL,
  Textarea,
} from "@/components/ui";
import { useToast } from "@/components/toast";

const PRIORITY_LABELS: Record<Priority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

export default function TasksPage() {
  const { toast } = useToast();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);

  const [view, setView] = useState<"list" | "board">("list");
  const [statusFilter, setStatusFilter] = useState<"all" | TaskStatus>("all");
  const [priorityFilter, setPriorityFilter] = useState<"all" | Priority>("all");
  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [showCompleted, setShowCompleted] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const [t, s, p, l] = await Promise.all([
        apiGet<Task[]>("/api/tasks"),
        apiGet<Staff[]>("/api/staff"),
        apiGet<Patient[]>("/api/patients"),
        apiGet<Lead[]>("/api/leads"),
      ]);
      setTasks(t);
      setStaff(s);
      setPatients(p);
      setLeads(l);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not load tasks", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: tasks.length, todo: 0, in_progress: 0, done: 0 };
    tasks.forEach((t) => {
      c[t.status] = (c[t.status] ?? 0) + 1;
    });
    return c;
  }, [tasks]);

  const overdueCount = useMemo(
    () => tasks.filter((t) => t.status !== "done" && t.is_overdue).length,
    [tasks]
  );

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
      if (assigneeFilter !== "all" && t.assigned_to !== Number(assigneeFilter)) return false;
      return true;
    });
  }, [tasks, statusFilter, priorityFilter, assigneeFilter]);

  const openRows = filtered.filter((t) => t.status !== "done");
  const doneRows = filtered.filter((t) => t.status === "done");

  async function changeStatus(t: Task, status: TaskStatus) {
    setBusyId(t.id);
    try {
      await apiSend(`/api/tasks/${t.id}`, "PATCH", { status });
      toast(
        status === "done"
          ? `Task "${t.title}" completed`
          : `"${t.title}" moved to ${TASK_STATUS_LABELS[status].toLowerCase()}`
      );
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not update task", "error");
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiSend(`/api/tasks/${deleteTarget.id}`, "DELETE");
      toast("Task deleted");
      setDeleteTarget(null);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not delete task", "error");
    } finally {
      setDeleting(false);
    }
  }

  const statusOptions: Array<{ value: "all" | TaskStatus; label: string; count: number }> = [
    { value: "all", label: "All", count: counts.all },
    ...TASK_STATUSES.map((s) => ({
      value: s,
      label: TASK_STATUS_LABELS[s],
      count: counts[s] ?? 0,
    })),
  ];

  const subtitle =
    tasks.length === 0
      ? "Assign clinic work to doctors, front desk, and nursing staff."
      : `${counts.todo} to do Â· ${counts.in_progress} in progress Â· ${overdueCount} overdue`;

  function TaskRow({ task }: { task: Task }) {
    const related = task.patient_name ?? task.lead_name;
    return (
      <li className="flex flex-col gap-3 border-b border-line px-5 py-3.5 last:border-b-0 hover:bg-wash/40 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p
              className={cn(
                "text-[13.5px] font-semibold",
                task.status === "done" ? "text-muted line-through" : "text-ink"
              )}
            >
              {task.title}
            </p>
            <StatusPill tone={PRIORITY_TONE[task.priority]}>{task.priority}</StatusPill>
          </div>
          {task.description ? (
            <p className="mt-1 line-clamp-2 text-[12px] text-muted">{task.description}</p>
          ) : null}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted">
            {related ? (
              <span>
                {task.patient_id ? (
                  <Link
                    href={`/patients/${task.patient_id}`}
                    className="font-medium text-ink hover:text-primary hover:underline"
                  >
                    {related}
                  </Link>
                ) : (
                  <span className="font-medium text-ink">{related}</span>
                )}{" "}
                <span className="text-faint">Â· {task.patient_id ? "Patient" : "Lead"}</span>
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1">
              <Avatar name={task.assignee_name ?? "Unassigned"} size="xs" />
              {task.assignee_name ?? "Unassigned"}
            </span>
            {task.due_at ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1",
                  task.is_overdue && "font-semibold text-danger"
                )}
              >
                <CalendarClock className="h-3.5 w-3.5" />
                {dueRelativeLabel(task.due_at, task.is_overdue)}
              </span>
            ) : (
              <span className="text-faint">No due date</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 sm:shrink-0">
          <select
            aria-label={`Status for ${task.title}`}
            value={task.status}
            disabled={busyId === task.id}
            onChange={(e) => void changeStatus(task, e.target.value as TaskStatus)}
            className={cn(
              "h-7 rounded-full border px-2.5 text-[11px] font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-60",
              TONE_PILL[TASK_TONE[task.status]]
            )}
          >
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {TASK_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
          <IconButton
            icon={Pencil}
            label="Edit task"
            onClick={() => {
              setEditing(task);
              setFormOpen(true);
            }}
          />
          <IconButton
            icon={Trash2}
            label="Delete task"
            tone="danger"
            onClick={() => setDeleteTarget(task)}
          />
        </div>
      </li>
    );
  }

  return (
    <div className="animate-rise-in">
      <PageHeader
        title="Tasks"
        subtitle={subtitle}
        actions={
          <Button
            icon={Plus}
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            Assign task
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <FilterPills options={statusOptions} value={statusFilter} onChange={setStatusFilter} />
          <div className="inline-flex w-fit rounded-lg border border-line-strong bg-surface p-0.5">
            <button
              type="button"
              onClick={() => setView("list")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] font-semibold transition-colors",
                view === "list" ? "bg-primary-soft text-primary-deep" : "text-muted hover:text-ink"
              )}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
            <button
              type="button"
              onClick={() => setView("board")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] font-semibold transition-colors",
                view === "board" ? "bg-primary-soft text-primary-deep" : "text-muted hover:text-ink"
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Board
            </button>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as "all" | Priority)}
            aria-label="Filter by priority"
            className="sm:w-40"
          >
            <option value="all">All priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]} priority
              </option>
            ))}
          </Select>
          <Select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            aria-label="Filter by assignee"
            className="sm:w-48"
          >
            <option value="all">All team members</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {loading ? (
        <Card className="p-4">
          <div className="space-y-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={ListChecks}
            title={tasks.length === 0 ? "No tasks yet" : "No tasks match these filters"}
            description={
              tasks.length === 0
                ? "Assign a task to a team member so clinic work has a clear owner."
                : "Try another status, priority, or team member."
            }
            action={
              tasks.length === 0 ? (
                <Button
                  icon={Plus}
                  onClick={() => {
                    setEditing(null);
                    setFormOpen(true);
                  }}
                >
                  Assign task
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setStatusFilter("all");
                    setPriorityFilter("all");
                    setAssigneeFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              )
            }
          />
        </Card>
      ) : view === "board" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {TASK_STATUSES.map((status) => {
            const rows = filtered.filter((t) => t.status === status);
            return (
              <div key={status} className="rounded-2xl border border-line bg-wash/50 p-3">
                <div className="mb-3 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <StatusPill tone={TASK_TONE[status]}>{TASK_STATUS_LABELS[status]}</StatusPill>
                    <span className="text-[11.5px] font-semibold tabular-nums text-muted">
                      {rows.length}
                    </span>
                  </div>
                </div>
                <div className="space-y-2.5">
                  {rows.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-line-strong px-3 py-6 text-center text-[12px] text-faint">
                      Nothing here
                    </p>
                  ) : (
                    rows.map((t) => (
                      <div
                        key={t.id}
                        className="rounded-xl border border-line bg-surface p-3.5 shadow-[0_1px_2px_rgba(18,38,34,0.04)]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={cn(
                              "text-[13px] font-semibold leading-snug",
                              t.status === "done" ? "text-muted line-through" : "text-ink"
                            )}
                          >
                            {t.title}
                          </p>
                          <StatusPill tone={PRIORITY_TONE[t.priority]}>{t.priority}</StatusPill>
                        </div>
                        {t.description ? (
                          <p className="mt-1.5 line-clamp-2 text-[11.5px] text-muted">{t.description}</p>
                        ) : null}
                        {(t.patient_name || t.lead_name) ? (
                          <p className="mt-2 text-[11.5px] text-muted">
                            {t.patient_id ? (
                              <Link
                                href={`/patients/${t.patient_id}`}
                                className="font-medium text-ink hover:text-primary hover:underline"
                              >
                                {t.patient_name}
                              </Link>
                            ) : (
                              <span className="font-medium text-ink">{t.lead_name}</span>
                            )}
                          </p>
                        ) : null}
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
                          {t.assignee_name ? (
                            <span className="inline-flex items-center gap-1">
                              <Avatar name={t.assignee_name} size="xs" /> {t.assignee_name}
                            </span>
                          ) : (
                            <span className="text-faint">Unassigned</span>
                          )}
                          {t.due_at ? (
                            <span className={cn(t.is_overdue && "font-semibold text-danger")}>
                              Â· {dueRelativeLabel(t.due_at, t.is_overdue)}
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5">
                          <select
                            aria-label={`Move ${t.title}`}
                            value={t.status}
                            disabled={busyId === t.id}
                            onChange={(e) => void changeStatus(t, e.target.value as TaskStatus)}
                            className={cn(
                              "h-7 rounded-full border px-2 text-[11px] font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30",
                              TONE_PILL[TASK_TONE[t.status]]
                            )}
                          >
                            {TASK_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {TASK_STATUS_LABELS[s]}
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center gap-0.5">
                            <IconButton
                              size="sm"
                              icon={Pencil}
                              label="Edit task"
                              onClick={() => {
                                setEditing(t);
                                setFormOpen(true);
                              }}
                            />
                            <IconButton
                              size="sm"
                              icon={Trash2}
                              label="Delete task"
                              tone="danger"
                              onClick={() => setDeleteTarget(t)}
                            />
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          {openRows.length > 0 ? (
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-line bg-wash/40 px-5 py-3">
                <h2 className="font-display text-[16px] font-semibold text-ink">Open tasks</h2>
                <span className="text-[11.5px] font-semibold tabular-nums text-muted">
                  {openRows.length}
                </span>
              </div>
              <ul>
                {openRows.map((t) => (
                  <TaskRow key={t.id} task={t} />
                ))}
              </ul>
            </Card>
          ) : null}

          {doneRows.length > 0 ? (
            <Card className="overflow-hidden">
              <button
                type="button"
                onClick={() => setShowCompleted((v) => !v)}
                aria-expanded={showCompleted}
                className="flex w-full items-center justify-between bg-wash/40 px-5 py-3 text-left"
              >
                <span className="flex items-center gap-2">
                  {showCompleted ? (
                    <ChevronDown className="h-4 w-4 text-muted" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-muted" />
                  )}
                  <span className="font-display text-[16px] font-semibold text-ink">Completed</span>
                  <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted">
                    {doneRows.length}
                  </span>
                </span>
                <span className="text-[11.5px] text-muted">
                  {showCompleted ? "Hide" : "Show"}
                </span>
              </button>
              {showCompleted ? (
                <ul>
                  {doneRows.map((t) => (
                    <TaskRow key={t.id} task={t} />
                  ))}
                </ul>
              ) : null}
            </Card>
          ) : null}

          {openRows.length === 0 && doneRows.length === 0 ? (
            <Card>
              <EmptyState
                icon={ListChecks}
                title="Nothing in this view"
                description="Change the filters to see other tasks."
              />
            </Card>
          ) : null}
        </div>
      )}

      <TaskFormModal
        open={formOpen}
        task={editing}
        staff={staff}
        patients={patients}
        leads={leads}
        onClose={() => setFormOpen(false)}
        onSaved={async (saved, isNew) => {
          toast(isNew ? `Task "${saved.title}" assigned` : `Task "${saved.title}" updated`);
          setFormOpen(false);
          await load();
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete task?"
        message={`"${deleteTarget?.title ?? ""}" will be removed permanently.`}
        confirmLabel="Delete task"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function TaskFormModal({
  open,
  task,
  staff,
  patients,
  leads,
  onClose,
  onSaved,
}: {
  open: boolean;
  task: Task | null;
  staff: Staff[];
  patients: Patient[];
  leads: Lead[];
  onClose: () => void;
  onSaved: (task: Task, isNew: boolean) => void | Promise<void>;
}) {
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [linkValue, setLinkValue] = useState("");
  const [assignee, setAssignee] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [status, setStatus] = useState<TaskStatus>("todo");
  const [due, setDue] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(task?.title ?? "");
    setDescription(task?.description ?? "");
    setLinkValue(
      task?.patient_id
        ? `patient:${task.patient_id}`
        : task?.lead_id
          ? `lead:${task.lead_id}`
          : ""
    );
    setAssignee(task?.assigned_to ? String(task.assigned_to) : "");
    setPriority(task?.priority ?? "medium");
    setStatus(task?.status ?? "todo");
    setDue(task?.due_at ? toLocalInput(task.due_at) : "");
    setErrors({});
  }, [open, task]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setErrors({ title: "Add a short title" });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      let patientId: number | null = null;
      let leadId: number | null = null;
      if (linkValue.startsWith("patient:")) patientId = Number(linkValue.split(":")[1]);
      if (linkValue.startsWith("lead:")) leadId = Number(linkValue.split(":")[1]);
      const payload = {
        title,
        description,
        patient_id: patientId,
        lead_id: leadId,
        assigned_to: assignee ? Number(assignee) : null,
        priority,
        status,
        due_at: due ? localInputToIso(due) : null,
      };
      const saved = task
        ? await apiSend<Task>(`/api/tasks/${task.id}`, "PATCH", payload)
        : await apiSend<Task>("/api/tasks", "POST", payload);
      await onSaved(saved, !task);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save task", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={task ? "Edit task" : "Assign task"}
      description={task ? "Update details, owner, or status." : "Give clinic work a clear owner and due date."}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="task-form" loading={saving}>
            {task ? "Save changes" : "Assign task"}
          </Button>
        </>
      }
    >
      <form id="task-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Title" required error={errors.title} className="sm:col-span-2">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Collect lab reports"
            autoFocus
          />
        </Field>
        <Field label="Description" className="sm:col-span-2">
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Steps, context, or what done looks like"
            className="min-h-[64px]"
          />
        </Field>
        <Field label="Assign to">
          <Select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            <option value="">Unassigned</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.role})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Related to (optional)">
          <Select value={linkValue} onChange={(e) => setLinkValue(e.target.value)}>
            <option value="">Not linked</option>
            <optgroup label="Patients">
              {patients.map((p) => (
                <option key={p.id} value={`patient:${p.id}`}>
                  {p.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Leads">
              {leads
                .filter((l) => l.status !== "converted")
                .map((l) => (
                  <option key={l.id} value={`lead:${l.id}`}>
                    {l.name}
                  </option>
                ))}
            </optgroup>
          </Select>
        </Field>
        <Field label="Priority">
          <Select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status">
          <Select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {TASK_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Due date and time (optional)" className="sm:col-span-2">
          <Input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}
