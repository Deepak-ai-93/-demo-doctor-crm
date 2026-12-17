"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  Check,
  Clock,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { apiGet, apiSend } from "@/lib/api";
import type { FollowUp, Lead, Patient, Staff } from "@/lib/types";
import { cn, dueRelativeLabel, localInputToIso, toLocalInput } from "@/lib/utils";
import {
  Avatar,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  FilterPills,
  FOLLOWUP_TONE,
  IconButton,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  StatusPill,
  Textarea,
} from "@/components/ui";
import { useToast } from "@/components/toast";

type Tab = "all" | "overdue" | "today" | "upcoming" | "completed";
type LinkType = "patient" | "lead";

function defaultDueLocal() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  return toLocalInput(d.toISOString());
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function endOfToday() {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

function bucketOf(f: FollowUp): Exclude<Tab, "all"> {
  if (f.status === "done") return "completed";
  const due = new Date(f.due_at).getTime();
  if (f.status === "pending") {
    if (due < Date.now()) return "overdue";
    if (due >= startOfToday() && due <= endOfToday()) return "today";
    if (due > endOfToday()) return "upcoming";
  }
  return "upcoming";
}

export default function FollowUpsPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<FollowUp[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("all");
  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [busyId, setBusyId] = useState<number | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<FollowUp | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FollowUp | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [f, s, p, l] = await Promise.all([
        apiGet<FollowUp[]>("/api/follow-ups"),
        apiGet<Staff[]>("/api/staff"),
        apiGet<Patient[]>("/api/patients"),
        apiGet<Lead[]>("/api/leads"),
      ]);
      setItems(f);
      setStaff(s);
      setPatients(p);
      setLeads(l);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not load follow-ups", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const scoped = useMemo(() => {
    if (assigneeFilter === "all") return items;
    return items.filter((f) => f.assigned_to === Number(assigneeFilter));
  }, [items, assigneeFilter]);

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { all: scoped.length, overdue: 0, today: 0, upcoming: 0, completed: 0 };
    scoped.forEach((f) => {
      const b = bucketOf(f);
      c[b]++;
    });
    return c;
  }, [scoped]);

  const tabOptions: Array<{ value: Tab; label: string; count: number }> = [
    { value: "all", label: "All", count: counts.all },
    { value: "overdue", label: "Overdue", count: counts.overdue },
    { value: "today", label: "Today", count: counts.today },
    { value: "upcoming", label: "Upcoming", count: counts.upcoming },
    { value: "completed", label: "Completed", count: counts.completed },
  ];

  const groups = useMemo(() => {
    const filtered = tab === "all" ? scoped : scoped.filter((f) => bucketOf(f) === tab);
    const order: Array<{ key: Exclude<Tab, "all">; title: string }> = [
      { key: "overdue", title: "Overdue" },
      { key: "today", title: "Today" },
      { key: "upcoming", title: "Upcoming" },
      { key: "completed", title: "Completed" },
    ];
    return order
      .map(({ key, title }) => ({
        key,
        title,
        rows: filtered.filter((f) => bucketOf(f) === key),
      }))
      .filter((g) => g.rows.length > 0);
  }, [scoped, tab]);

  const totalOverdue = items.filter((f) => f.status === "pending" && f.is_overdue).length;
  const totalToday = items.filter(
    (f) =>
      f.status === "pending" &&
      new Date(f.due_at).getTime() >= startOfToday() &&
      new Date(f.due_at).getTime() <= endOfToday() &&
      !f.is_overdue
  ).length;

  async function markDone(f: FollowUp) {
    setBusyId(f.id);
    try {
      await apiSend(`/api/follow-ups/${f.id}`, "PATCH", { status: "done" });
      toast(`"${f.title}" marked as done`);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not update follow-up", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiSend(`/api/follow-ups/${deleteTarget.id}`, "DELETE");
      toast("Follow-up deleted");
      setDeleteTarget(null);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not delete follow-up", "error");
    } finally {
      setDeleting(false);
    }
  }

  const subtitle =
    items.length === 0
      ? "Plan check-in calls and visits for leads and patients."
      : `${totalOverdue} overdue Â· ${totalToday} due today Â· next 7 days covered.`;

  return (
    <div className="animate-rise-in">
      <PageHeader
        title="Follow-ups"
        subtitle={subtitle}
        actions={
          <Button
            icon={Plus}
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            Schedule follow-up
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3">
        <FilterPills options={tabOptions} value={tab} onChange={setTab} />
        <div className="flex items-center gap-2">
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
      ) : groups.length === 0 ? (
        <Card>
          <EmptyState
            icon={CalendarClock}
            title={items.length === 0 ? "No follow-ups yet" : "Nothing in this view"}
            description={
              items.length === 0
                ? "Schedule a follow-up for a lead or patient so nothing slips through."
                : "Try another tab or team member filter."
            }
            action={
              <Button
                icon={Plus}
                onClick={() => {
                  setEditing(null);
                  setFormOpen(true);
                }}
              >
                Schedule follow-up
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <Card key={group.key} className="overflow-hidden">
              <div className="flex items-center gap-2 border-b border-line bg-wash/40 px-5 py-3">
                <h2 className="font-display text-[16px] font-semibold text-ink">{group.title}</h2>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                    group.key === "overdue" ? "bg-danger-soft text-danger" : "bg-surface text-muted border border-line"
                  )}
                >
                  {group.rows.length}
                </span>
              </div>
              <ul>
                {group.rows.map((f) => {
                  const name = f.patient_name ?? f.lead_name ?? "Unknown";
                  const overdue = f.status === "pending" && f.is_overdue;
                  return (
                    <li
                      key={f.id}
                      className={cn(
                        "border-b border-line px-5 py-3.5 last:border-b-0 hover:bg-wash/40",
                        overdue && "border-l-2 border-l-danger",
                        f.status === "cancelled" && "opacity-65"
                      )}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[13.5px] font-semibold text-ink">{f.title}</p>
                            <StatusPill tone={overdue ? "danger" : FOLLOWUP_TONE[f.status]}>
                              {overdue ? "overdue" : f.status}
                            </StatusPill>
                          </div>
                          {f.notes ? (
                            <p className="mt-1 line-clamp-2 text-[12px] text-muted">{f.notes}</p>
                          ) : null}
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted">
                            <span className="inline-flex items-center gap-1">
                              {f.patient_id ? (
                                <Users className="h-3.5 w-3.5 text-faint" />
                              ) : (
                                <UserPlus className="h-3.5 w-3.5 text-faint" />
                              )}
                              {f.patient_id ? (
                                <Link
                                  href={`/patients/${f.patient_id}`}
                                  className="font-medium text-ink hover:text-primary hover:underline"
                                >
                                  {name}
                                </Link>
                              ) : (
                                <span className="font-medium text-ink">{name}</span>
                              )}
                              <span className="text-faint">Â· {f.patient_id ? "Patient" : "Lead"}</span>
                            </span>
                            <span
                              className={cn(
                                "inline-flex items-center gap-1",
                                overdue && "font-semibold text-danger"
                              )}
                            >
                              <Clock className="h-3.5 w-3.5" />
                              {dueRelativeLabel(f.due_at, overdue)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Avatar name={f.assignee_name ?? "Unassigned"} size="xs" />
                              {f.assignee_name ?? "Unassigned"}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 sm:shrink-0">
                          {f.status === "pending" ? (
                            <Button
                              size="sm"
                              variant={overdue ? "primary" : "secondary"}
                              icon={Check}
                              loading={busyId === f.id}
                              onClick={() => void markDone(f)}
                            >
                              Mark done
                            </Button>
                          ) : null}
                          <IconButton
                            icon={Pencil}
                            label="Edit follow-up"
                            onClick={() => {
                              setEditing(f);
                              setFormOpen(true);
                            }}
                          />
                          <IconButton
                            icon={Trash2}
                            label="Delete follow-up"
                            tone="danger"
                            onClick={() => setDeleteTarget(f)}
                          />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ))}
        </div>
      )}

      <FollowUpFormModal
        open={formOpen}
        followUp={editing}
        staff={staff}
        patients={patients}
        leads={leads}
        onClose={() => setFormOpen(false)}
        onSaved={async (saved, isNew) => {
          toast(isNew ? `Follow-up scheduled for ${saved.patient_name ?? saved.lead_name}` : "Follow-up updated");
          setFormOpen(false);
          await load();
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete follow-up?"
        message={`"${deleteTarget?.title ?? ""}" will be removed permanently.`}
        confirmLabel="Delete follow-up"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function FollowUpFormModal({
  open,
  followUp,
  staff,
  patients,
  leads,
  onClose,
  onSaved,
}: {
  open: boolean;
  followUp: FollowUp | null;
  staff: Staff[];
  patients: Patient[];
  leads: Lead[];
  onClose: () => void;
  onSaved: (followUp: FollowUp, isNew: boolean) => void | Promise<void>;
}) {
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [linkType, setLinkType] = useState<LinkType>("patient");
  const [linkId, setLinkId] = useState("");
  const [due, setDue] = useState(defaultDueLocal());
  const [assignee, setAssignee] = useState("");
  const [status, setStatus] = useState("pending");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(followUp?.title ?? "");
    setLinkType(followUp?.lead_id && !followUp.patient_id ? "lead" : "patient");
    setLinkId(
      followUp?.patient_id
        ? String(followUp.patient_id)
        : followUp?.lead_id
          ? String(followUp.lead_id)
          : ""
    );
    setDue(followUp ? toLocalInput(followUp.due_at) : defaultDueLocal());
    setAssignee(followUp?.assigned_to ? String(followUp.assigned_to) : "");
    setStatus(followUp?.status ?? "pending");
    setNotes(followUp?.notes ?? "");
    setErrors({});
  }, [open, followUp]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!title.trim()) nextErrors.title = "Add a short title";
    if (!linkId) nextErrors.link = `Choose a ${linkType}`;
    if (!due) nextErrors.due = "Pick a due date and time";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).some((k) => nextErrors[k])) return;

    setSaving(true);
    try {
      const payload = {
        title,
        due_at: localInputToIso(due),
        patient_id: linkType === "patient" ? Number(linkId) : null,
        lead_id: linkType === "lead" ? Number(linkId) : null,
        assigned_to: assignee ? Number(assignee) : null,
        notes,
        status,
      };
      const saved = followUp
        ? await apiSend<FollowUp>(`/api/follow-ups/${followUp.id}`, "PATCH", payload)
        : await apiSend<FollowUp>("/api/follow-ups", "POST", payload);
      await onSaved(saved, !followUp);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save follow-up", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={followUp ? "Edit follow-up" : "Schedule follow-up"}
      description="Link the follow-up to a lead or patient and assign it to a team member."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="followup-form" loading={saving}>
            {followUp ? "Save changes" : "Schedule follow-up"}
          </Button>
        </>
      }
    >
      <form id="followup-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Title" required error={errors.title} className="sm:col-span-2">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Confirm appointment slot"
            autoFocus
          />
        </Field>

        <div className="sm:col-span-2">
          <span className="mb-1.5 block text-[12.5px] font-medium text-ink">
            Link to <span className="text-danger">*</span>
          </span>
          <div className="mb-2 inline-flex rounded-lg border border-line-strong bg-wash/60 p-0.5">
            {(["patient", "lead"] as LinkType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setLinkType(t);
                  setLinkId("");
                }}
                className={cn(
                  "rounded-md px-3 py-1 text-[12px] font-semibold capitalize transition-colors",
                  linkType === t ? "bg-surface text-primary-deep shadow-sm" : "text-muted hover:text-ink"
                )}
              >
                {t}
              </button>
            ))}
          </div>
          <Select
            value={linkId}
            onChange={(e) => setLinkId(e.target.value)}
            aria-label={`Choose ${linkType}`}
          >
            <option value="">Select a {linkType}...</option>
            {linkType === "patient"
              ? patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} Â· {p.phone}
                  </option>
                ))
              : leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} Â· {l.phone}
                  </option>
                ))}
          </Select>
          {errors.link ? (
            <span className="mt-1 block text-[11.5px] text-danger">{errors.link}</span>
          ) : null}
        </div>

        <Field label="Due date and time" required error={errors.due}>
          <Input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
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
        {followUp ? (
          <Field label="Status">
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="pending">Pending</option>
              <option value="done">Done</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </Field>
        ) : null}
        <Field label="Notes" className={followUp ? "sm:col-span-1" : "sm:col-span-2"}>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Anything to remember before the call or visit"
            className="min-h-[60px]"
          />
        </Field>
      </form>
    </Modal>
  );
}
