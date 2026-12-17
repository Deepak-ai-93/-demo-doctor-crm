"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  Check,
  Download,
  Eye,
  FileUp,
  ListChecks,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { apiGet, apiSend } from "@/lib/api";
import {
  DEPARTMENTS,
  LEAD_SOURCES,
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  type FollowUp,
  type ImportResult,
  type Lead,
  type LeadStatus,
  type Staff,
  type Task,
} from "@/lib/types";
import { localInputToIso, cn, dueRelativeLabel, formatDate, toLocalInput } from "@/lib/utils";
import { parseCsv, SAMPLE_CSV } from "@/lib/csv";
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
  LEAD_TONE,
  Modal,
  PRIORITY_TONE,
  SearchInput,
  Select,
  Skeleton,
  StatusPill,
  TONE_PILL,
  Textarea,
} from "@/components/ui";
import { useToast } from "@/components/toast";
import { PageHeader } from "@/components/ui";

function defaultDueLocal() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  return toLocalInput(d.toISOString());
}

export default function LeadsPage() {
  const { toast } = useToast();
  const router = useRouter();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | LeadStatus>("all");
  const [sourceFilter, setSourceFilter] = useState("all");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Lead | null>(null);
  const [detailLead, setDetailLead] = useState<Lead | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [convertTarget, setConvertTarget] = useState<Lead | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Lead | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [converting, setConverting] = useState(false);
  const [busyStatus, setBusyStatus] = useState<number | null>(null);

  const loadLeads = useCallback(async () => {
    const data = await apiGet<Lead[]>("/api/leads");
    setLeads(data);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [leadData, staffData] = await Promise.all([
          apiGet<Lead[]>("/api/leads"),
          apiGet<Staff[]>("/api/staff"),
        ]);
        if (!active) return;
        setLeads(leadData);
        setStaff(staffData);
      } catch (e) {
        if (active) toast(e instanceof Error ? e.message : "Could not load leads", "error");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [toast]);

  const counts = useMemo(() => {
    const base: Record<string, number> = { all: leads.length };
    LEAD_STATUSES.forEach((s) => (base[s] = 0));
    leads.forEach((l) => {
      base[l.status] = (base[l.status] ?? 0) + 1;
    });
    return base;
  }, [leads]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      if (sourceFilter !== "all" && l.source !== sourceFilter) return false;
      if (q) {
        const hay =
          `${l.name} ${l.phone} ${l.whatsapp ?? ""} ${l.email ?? ""} ${l.department ?? ""} ${l.source} ${l.notes ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leads, search, statusFilter, sourceFilter]);

  async function changeStatus(lead: Lead, status: LeadStatus) {
    if (status === lead.status) return;
    setBusyStatus(lead.id);
    const prev = leads;
    setLeads((cur) => cur.map((l) => (l.id === lead.id ? { ...l, status } : l)));
    try {
      await apiSend<Lead>(`/api/leads/${lead.id}`, "PATCH", { status });
      toast(`${lead.name} marked as ${LEAD_STATUS_LABELS[status].toLowerCase()}`);
    } catch (e) {
      setLeads(prev);
      toast(e instanceof Error ? e.message : "Could not update status", "error");
    } finally {
      setBusyStatus(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiSend(`/api/leads/${deleteTarget.id}`, "DELETE");
      toast(`Lead ${deleteTarget.name} deleted`);
      setDeleteTarget(null);
      await loadLeads();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not delete lead", "error");
    } finally {
      setDeleting(false);
    }
  }

  async function confirmConvert() {
    if (!convertTarget) return;
    setConverting(true);
    try {
      const patient = await apiSend<{ id: number; name: string }>(
        `/api/leads/${convertTarget.id}/convert`,
        "POST"
      );
      toast(`${convertTarget.name} is now a patient`);
      setConvertTarget(null);
      router.push(`/patients/${patient.id}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not convert lead", "error");
      setConverting(false);
    }
  }

  const statusOptions: Array<{ value: "all" | LeadStatus; label: string; count: number }> = [
    { value: "all", label: "All", count: counts.all ?? 0 },
    ...LEAD_STATUSES.map((s) => ({
      value: s,
      label: LEAD_STATUS_LABELS[s],
      count: counts[s] ?? 0,
    })),
  ];

  return (
    <div className="animate-rise-in">
      <PageHeader
        title="Leads"
        subtitle="Track enquiries from first contact to booked appointment."
        actions={
          <>
            <Button variant="secondary" icon={Upload} onClick={() => setImportOpen(true)}>
              Import CSV
            </Button>
            <Button
              icon={Plus}
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              Add lead
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3">
        <FilterPills options={statusOptions} value={statusFilter} onChange={setStatusFilter} />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search by name, phone, department or notes"
            className="sm:max-w-sm"
          />
          <Select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            aria-label="Filter by source"
            className="sm:w-44"
          >
            <option value="all">All sources</option>
            {LEAD_SOURCES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {loading ? (
        <Card className="p-4">
          <div className="space-y-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={UserPlus}
            title={leads.length === 0 ? "No leads yet" : "No leads match these filters"}
            description={
              leads.length === 0
                ? "Upload a CSV from a camp or website enquiry form, or add the first lead by hand."
                : "Try a different search term or clear the filters."
            }
            action={
              leads.length === 0 ? (
                <>
                  <Button variant="secondary" icon={Upload} onClick={() => setImportOpen(true)}>
                    Import CSV
                  </Button>
                  <Button
                    icon={Plus}
                    onClick={() => {
                      setEditing(null);
                      setFormOpen(true);
                    }}
                  >
                    Add lead
                  </Button>
                </>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("all");
                    setSourceFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <>
          {/* Desktop table */}
          <Card className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-line bg-wash/60 text-[11.5px] font-semibold text-muted">
                    <th className="px-5 py-3">Lead</th>
                    <th className="px-4 py-3">Phone / WhatsApp</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Added</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((lead) => {
                    const locked = lead.status === "converted";
                    return (
                      <tr
                        key={lead.id}
                        className="border-b border-line last:border-b-0 hover:bg-wash/40"
                      >
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <Avatar name={lead.name} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate text-[13px] font-semibold text-ink">
                                {lead.name}
                              </p>
                              <p className="truncate text-[11.5px] text-muted">
                                {lead.email || lead.notes || "No notes"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[12.5px] tabular-nums text-muted">
                          <p className="flex items-center gap-1.5">
                            <Phone className="h-3 w-3 text-faint" /> {lead.phone}
                          </p>
                          {lead.whatsapp ? (
                            <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px]">
                              <MessageCircle className="h-3 w-3 text-primary" /> {lead.whatsapp}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          {lead.department ? (
                            <span className="whitespace-nowrap rounded-md border border-primary/20 bg-primary-soft/60 px-2 py-0.5 text-[11.5px] font-medium text-primary-deep">
                              {lead.department}
                            </span>
                          ) : (
                            <span className="text-[12px] text-faint">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            aria-label={`Status for ${lead.name}`}
                            value={lead.status}
                            disabled={locked || busyStatus === lead.id}
                            onChange={(e) => void changeStatus(lead, e.target.value as LeadStatus)}
                            className={cn(
                              "h-7 rounded-full border px-2.5 text-[11px] font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:cursor-default disabled:opacity-90",
                              TONE_PILL[LEAD_TONE[lead.status]]
                            )}
                          >
                            {(locked ? (["converted"] as LeadStatus[]) : LEAD_STATUSES.filter((s) => s !== "converted")).map(
                              (s) => (
                                <option key={s} value={s}>
                                  {LEAD_STATUS_LABELS[s]}
                                </option>
                              )
                            )}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-md border border-line bg-wash/70 px-2 py-0.5 text-[11.5px] font-medium text-muted">
                            {lead.source}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[12px] text-muted">
                          {formatDate(lead.created_at)}
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <IconButton
                              icon={Eye}
                              label="View lead"
                              onClick={() => setDetailLead(lead)}
                            />
                            {lead.converted_patient_id ? (
                              <IconButton
                                icon={UserCheck}
                                label="Open patient record"
                                tone="primary"
                                onClick={() => router.push(`/patients/${lead.converted_patient_id}`)}
                              />
                            ) : lead.status !== "lost" ? (
                              <IconButton
                                icon={UserCheck}
                                label="Convert to patient"
                                tone="primary"
                                onClick={() => setConvertTarget(lead)}
                              />
                            ) : null}
                            <IconButton
                              icon={Pencil}
                              label="Edit lead"
                              onClick={() => {
                                setEditing(lead);
                                setFormOpen(true);
                              }}
                            />
                            <IconButton
                              icon={Trash2}
                              label="Delete lead"
                              tone="danger"
                              onClick={() => setDeleteTarget(lead)}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {filtered.map((lead) => (
              <Card key={lead.id} className="p-4">
                <div className="flex items-start gap-3">
                  <Avatar name={lead.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold text-ink">{lead.name}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[12px] text-muted">
                      <Phone className="h-3 w-3" /> {lead.phone}
                    </p>
                    {lead.whatsapp ? (
                      <p className="mt-0.5 flex items-center gap-1 text-[12px] text-muted">
                        <MessageCircle className="h-3 w-3 text-primary" /> {lead.whatsapp}
                      </p>
                    ) : null}
                    {lead.department ? (
                      <span className="mt-1.5 inline-block rounded-md border border-primary/20 bg-primary-soft/60 px-1.5 py-0.5 text-[10.5px] font-semibold text-primary-deep">
                        {lead.department}
                      </span>
                    ) : null}
                  </div>
                  <StatusPill tone={LEAD_TONE[lead.status]}>
                    {LEAD_STATUS_LABELS[lead.status]}
                  </StatusPill>
                </div>
                {lead.notes ? (
                  <p className="mt-2.5 line-clamp-2 text-[12px] text-muted">{lead.notes}</p>
                ) : null}
                <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                  <span className="text-[11.5px] text-faint">
                    {lead.source} · {formatDate(lead.created_at)}
                  </span>
                  <div className="flex items-center gap-1">
                    <IconButton icon={Eye} label="View lead" onClick={() => setDetailLead(lead)} />
                    {lead.status !== "lost" && !lead.converted_patient_id ? (
                      <IconButton
                        icon={UserCheck}
                        label="Convert to patient"
                        tone="primary"
                        onClick={() => setConvertTarget(lead)}
                      />
                    ) : null}
                    <IconButton
                      icon={Pencil}
                      label="Edit lead"
                      onClick={() => {
                        setEditing(lead);
                        setFormOpen(true);
                      }}
                    />
                    <IconButton
                      icon={Trash2}
                      label="Delete lead"
                      tone="danger"
                      onClick={() => setDeleteTarget(lead)}
                    />
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      <LeadFormModal
        open={formOpen}
        lead={editing}
        onClose={() => setFormOpen(false)}
        onSaved={async (saved, isNew) => {
          toast(isNew ? `Lead ${saved.name} added` : `Lead ${saved.name} updated`);
          setFormOpen(false);
          await loadLeads();
        }}
      />

      <LeadDetailModal
        lead={detailLead}
        staff={staff}
        onClose={() => setDetailLead(null)}
        onEdit={(lead) => {
          setDetailLead(null);
          setEditing(lead);
          setFormOpen(true);
        }}
        onConvert={(lead) => {
          setDetailLead(null);
          setConvertTarget(lead);
        }}
        onDelete={(lead) => {
          setDetailLead(null);
          setDeleteTarget(lead);
        }}
        onOpenPatient={(pid) => router.push(`/patients/${pid}`)}
        onChanged={loadLeads}
      />

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={loadLeads}
      />

      <ConfirmDialog
        open={convertTarget !== null}
        title="Convert to patient?"
        message={
          convertTarget
            ? `${convertTarget.name} will be added to your patient records with their contact details and notes. The lead will be marked as converted.`
            : ""
        }
        confirmLabel="Convert to patient"
        loading={converting}
        danger={false}
        onConfirm={() => void confirmConvert()}
        onClose={() => setConvertTarget(null)}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete lead?"
        message={
          deleteTarget
            ? `${deleteTarget.name} and any follow-ups linked only to this lead will be removed. This cannot be undone.`
            : ""
        }
        confirmLabel="Delete lead"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

/* ------------------------------------------------------------ Lead form */

function LeadFormModal({
  open,
  lead,
  onClose,
  onSaved,
}: {
  open: boolean;
  lead: Lead | null;
  onClose: () => void;
  onSaved: (lead: Lead, isNew: boolean) => void | Promise<void>;
}) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState("");
  const [source, setSource] = useState("Website");
  const [status, setStatus] = useState<LeadStatus>("new");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(lead?.name ?? "");
    setPhone(lead?.phone ?? "");
    setWhatsapp(lead?.whatsapp ?? "");
    setEmail(lead?.email ?? "");
    setDepartment(lead?.department ?? "");
    setSource(lead?.source ?? "Website");
    setStatus(lead?.status ?? "new");
    setNotes(lead?.notes ?? "");
    setErrors({});
  }, [open, lead]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!name.trim()) nextErrors.name = "Enter the lead's name";
    if (!phone.trim()) nextErrors.phone = "Enter a phone number";
    else if (phone.replace(/\D/g, "").length < 10) nextErrors.phone = "Phone needs at least 10 digits";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const payload = {
        name,
        phone,
        whatsapp: whatsapp || null,
        email,
        department: department || null,
        source,
        status,
        notes,
      };
      const saved = lead
        ? await apiSend<Lead>(`/api/leads/${lead.id}`, "PATCH", payload)
        : await apiSend<Lead>("/api/leads", "POST", payload);
      await onSaved(saved, !lead);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save lead", "error");
    } finally {
      setSaving(false);
    }
  }

  const statusChoices: LeadStatus[] =
    lead?.status === "converted" ? ["converted"] : LEAD_STATUSES.filter((s) => s !== "converted");

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={lead ? "Edit lead" : "Add lead"}
      description={lead ? "Update contact details, status, or notes." : "Capture a new enquiry for the clinic."}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="lead-form" loading={saving}>
            {lead ? "Save changes" : "Add lead"}
          </Button>
        </>
      }
    >
      <form id="lead-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Full name" required error={errors.name}>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Rohan Sharma"
            autoFocus
          />
        </Field>
        <Field label="Phone" required error={errors.phone}>
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10-digit mobile number"
            inputMode="tel"
          />
        </Field>
        <Field label="WhatsApp number">
          <Input
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="Same as phone if blank"
            inputMode="tel"
          />
        </Field>
        <Field label="Email">
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
          />
        </Field>
        <Field label="Department">
          <Select value={department} onChange={(e) => setDepartment(e.target.value)}>
            <option value="">Not assigned</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Source">
          <Select value={source} onChange={(e) => setSource(e.target.value)}>
            {LEAD_SOURCES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status" className="sm:col-span-2">
          <Select
            value={status}
            onChange={(e) => setStatus(e.target.value as LeadStatus)}
            disabled={lead?.status === "converted"}
          >
            {statusChoices.map((s) => (
              <option key={s} value={s}>
                {LEAD_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Notes" className="sm:col-span-2">
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="What did they ask about? Any preferred time to call?"
          />
        </Field>
      </form>
    </Modal>
  );
}

/* --------------------------------------------------------- Lead details */

function LeadDetailModal({
  lead,
  staff,
  onClose,
  onEdit,
  onConvert,
  onDelete,
  onOpenPatient,
  onChanged,
}: {
  lead: Lead | null;
  staff: Staff[];
  onClose: () => void;
  onEdit: (lead: Lead) => void;
  onConvert: (lead: Lead) => void;
  onDelete: (lead: Lead) => void;
  onOpenPatient: (id: number) => void;
  onChanged: () => Promise<void> | void;
}) {
  const { toast } = useToast();
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState(defaultDueLocal());
  const [assignee, setAssignee] = useState("");
  const [saving, setSaving] = useState(false);

  const loadRelated = useCallback(async (leadId: number) => {
    setLoading(true);
    try {
      const [f, t] = await Promise.all([
        apiGet<FollowUp[]>(`/api/follow-ups?lead_id=${leadId}`),
        apiGet<Task[]>(`/api/tasks?lead_id=${leadId}`),
      ]);
      setFollowUps(f);
      setTasks(t);
    } catch {
      /* keep empty lists */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!lead) return;
    setTitle("");
    setDue(defaultDueLocal());
    setAssignee("");
    void loadRelated(lead.id);
  }, [lead, loadRelated]);

  if (!lead) return null;

  async function addFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!lead) return;
    if (!title.trim()) {
      toast("Add a title for the follow-up", "error");
      return;
    }
    setSaving(true);
    try {
      await apiSend("/api/follow-ups", "POST", {
        title,
        due_at: localInputToIso(due),
        lead_id: lead.id,
        assigned_to: assignee ? Number(assignee) : null,
      });
      toast("Follow-up scheduled");
      setTitle("");
      setDue(defaultDueLocal());
      await loadRelated(lead.id);
      await onChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not schedule follow-up", "error");
    } finally {
      setSaving(false);
    }
  }

  async function completeFollowUp(f: FollowUp) {
    if (!lead) return;
    try {
      await apiSend(`/api/follow-ups/${f.id}`, "PATCH", { status: "done" });
      toast("Follow-up marked as done");
      await loadRelated(lead.id);
      await onChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update follow-up", "error");
    }
  }

  return (
    <Modal
      open={true}
      onClose={onClose}
      title={lead.name}
      description={`${lead.source} lead · added ${formatDate(lead.created_at)}`}
      size="lg"
      footer={
        <>
          <Button variant="ghost" icon={Trash2} onClick={() => onDelete(lead)} className="mr-auto text-danger hover:bg-danger-soft hover:text-danger">
            Delete
          </Button>
          <Button variant="secondary" icon={Pencil} onClick={() => onEdit(lead)}>
            Edit
          </Button>
          {lead.converted_patient_id ? (
            <Button icon={UserCheck} onClick={() => onOpenPatient(lead.converted_patient_id!)}>
              Open patient
            </Button>
          ) : lead.status !== "lost" ? (
            <Button icon={UserCheck} onClick={() => onConvert(lead)}>
              Convert to patient
            </Button>
          ) : null}
        </>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill tone={LEAD_TONE[lead.status]}>{LEAD_STATUS_LABELS[lead.status]}</StatusPill>
          <span className="rounded-md border border-line bg-wash/70 px-2 py-0.5 text-[11.5px] font-medium text-muted">
            {lead.source}
          </span>
          {lead.department ? (
            <span className="rounded-md border border-primary/20 bg-primary-soft/60 px-2 py-0.5 text-[11.5px] font-medium text-primary-deep">
              {lead.department}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1 text-[12px] text-muted">
            <Phone className="h-3.5 w-3.5" /> {lead.phone}
          </span>
          {lead.whatsapp ? (
            <span className="inline-flex items-center gap-1 text-[12px] text-muted">
              <MessageCircle className="h-3.5 w-3.5 text-primary" /> WhatsApp {lead.whatsapp}
            </span>
          ) : null}
          {lead.email ? <span className="text-[12px] text-muted">· {lead.email}</span> : null}
        </div>

        {lead.notes ? (
          <div className="rounded-xl border border-line bg-wash/50 p-3.5">
            <p className="mb-1 text-[11.5px] font-semibold text-muted">Notes</p>
            <p className="whitespace-pre-line text-[13px] text-ink">{lead.notes}</p>
          </div>
        ) : null}

        <div>
          <div className="mb-2 flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-primary" />
            <h3 className="text-[13.5px] font-semibold text-ink">Follow-ups</h3>
          </div>
          {loading ? (
            <Skeleton className="h-16 w-full" />
          ) : followUps.length === 0 ? (
            <p className="text-[12.5px] text-muted">No follow-ups scheduled for this lead yet.</p>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {followUps.map((f) => (
                <li key={f.id} className="flex items-center gap-3 px-3.5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-semibold text-ink">{f.title}</p>
                    <p className={cn("text-[11.5px]", f.is_overdue ? "font-medium text-danger" : "text-muted")}>
                      {dueRelativeLabel(f.due_at, f.is_overdue)}
                      {f.assignee_name ? ` · ${f.assignee_name}` : ""}
                    </p>
                  </div>
                  <StatusPill tone={FOLLOWUP_TONE[f.status]}>{f.status}</StatusPill>
                  {f.status === "pending" ? (
                    <IconButton
                      icon={Check}
                      label="Mark follow-up done"
                      tone="primary"
                      onClick={() => void completeFollowUp(f)}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={addFollowUp} className="mt-3 grid gap-2 rounded-xl border border-dashed border-line-strong bg-wash/40 p-3 sm:grid-cols-[1fr_auto_auto_auto]">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Schedule a follow-up..."
              aria-label="Follow-up title"
            />
            <Input
              type="datetime-local"
              value={due}
              onChange={(e) => setDue(e.target.value)}
              aria-label="Follow-up due date"
              className="sm:w-48"
            />
            <Select
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              aria-label="Assign follow-up to"
              className="sm:w-36"
            >
              <option value="">Unassigned</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <Button type="submit" icon={Plus} loading={saving}>
              Add
            </Button>
          </form>
        </div>

        <div>
          <div className="mb-2 flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-primary" />
            <h3 className="text-[13.5px] font-semibold text-ink">Tasks</h3>
          </div>
          {tasks.length === 0 ? (
            <p className="text-[12.5px] text-muted">No tasks linked to this lead.</p>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {tasks.map((t) => (
                <li key={t.id} className="flex items-center gap-3 px-3.5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-semibold text-ink">{t.title}</p>
                    <p className="text-[11.5px] text-muted">
                      {t.assignee_name ?? "Unassigned"}
                      {t.due_at ? ` · ${dueRelativeLabel(t.due_at, t.is_overdue)}` : ""}
                    </p>
                  </div>
                  <StatusPill tone={PRIORITY_TONE[t.priority]}>{t.priority}</StatusPill>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}

/* ----------------------------------------------------------- CSV import */

function ImportModal({
  open,
  onClose,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  onImported: () => Promise<void> | void;
}) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [csvText, setCsvText] = useState("");
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setCsvText("");
    setFileName("");
    setResult(null);
    setError(null);
    setImporting(false);
    setDragOver(false);
  }

  function close() {
    reset();
    onClose();
  }

  useEffect(() => {
    if (open) reset();
  }, [open]);

  const preview = useMemo(() => {
    if (!csvText.trim()) return null;
    const rows = parseCsv(csvText);
    if (rows.length === 0) return null;
    return { header: rows[0], rows: rows.slice(1, 6), total: Math.max(0, rows.length - 1) };
  }, [csvText]);

  function readFile(file: File) {
    setError(null);
    setResult(null);
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result ?? ""));
    reader.onerror = () => setError("Could not read that file");
    reader.readAsText(file);
  }

  function downloadSample() {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "leads-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function runImport() {
    if (!csvText.trim()) {
      setError("Choose a CSV file or paste rows first");
      return;
    }
    setImporting(true);
    setError(null);
    try {
      const res = await apiSend<ImportResult>("/api/leads/import", "POST", { csv: csvText });
      setResult(res);
      await onImported();
      if (res.imported > 0) {
        toast(`${res.imported} lead${res.imported === 1 ? "" : "s"} imported`);
      } else {
        toast("No new leads were imported", "info");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed");
    } finally {
      setImporting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title="Import leads from CSV"
      description="Add enquiries collected from camps, website forms, or referral sheets."
      size="lg"
      footer={
        result ? (
          <Button onClick={close}>Done</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={downloadSample} icon={Download}>
              Download template
            </Button>
            <Button variant="primary" icon={FileUp} loading={importing} onClick={() => void runImport()}>
              Import {preview ? `${preview.total} row${preview.total === 1 ? "" : "s"}` : "leads"}
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        {result ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-green-200 bg-ok-soft/60 p-4">
                <p className="text-[11.5px] font-semibold text-ok">Imported</p>
                <p className="font-display text-3xl font-semibold tabular-nums text-ink">{result.imported}</p>
              </div>
              <div className="rounded-xl border border-line bg-wash/60 p-4">
                <p className="text-[11.5px] font-semibold text-muted">Skipped</p>
                <p className="font-display text-3xl font-semibold tabular-nums text-ink">{result.skipped}</p>
              </div>
            </div>
            {result.errors.length > 0 ? (
              <div className="rounded-xl border border-amber-200 bg-warn-soft/50 p-3.5">
                <p className="mb-1.5 text-[12px] font-semibold text-warn">Rows that need attention</p>
                <ul className="space-y-1 text-[12px] text-muted">
                  {result.errors.map((err, i) => (
                    <li key={i}>• {err}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <p className="text-[12.5px] text-muted">
              The lead list has been refreshed. You can fix skipped rows and import them again.
            </p>
          </div>
        ) : (
          <>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const file = e.dataTransfer.files?.[0];
                if (file) readFile(file);
              }}
              className={cn(
                "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 py-8 text-center transition-colors",
                dragOver ? "border-primary bg-primary-soft/50" : "border-line-strong bg-wash/40"
              )}
            >
              <span className="mb-2 inline-flex h-11 w-11 items-center justify-center rounded-full bg-primary-soft text-primary">
                <Upload className="h-5 w-5" />
              </span>
              <p className="text-[13px] font-semibold text-ink">
                {fileName ? fileName : "Drop your CSV here"}
              </p>
              <p className="mt-0.5 text-[12px] text-muted">
                Columns: name, phone, whatsapp, email, department, source, status, notes
              </p>
              <input
                ref={inputRef}
                type="file"
                accept=".csv,text/csv,text/plain"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) readFile(file);
                }}
              />
              <Button
                variant="secondary"
                size="sm"
                className="mt-3"
                onClick={() => inputRef.current?.click()}
              >
                Choose file
              </Button>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[12px] font-medium text-ink">Or paste CSV rows</span>
                {csvText ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCsvText("");
                      setFileName("");
                    }}
                    className="text-[11.5px] font-medium text-primary hover:underline"
                  >
                    Clear
                  </button>
                ) : null}
              </div>
              <Textarea
                value={csvText}
                onChange={(e) => {
                  setCsvText(e.target.value);
                  setFileName("");
                }}
                placeholder={SAMPLE_CSV}
                className="min-h-[110px] font-mono text-[11.5px]"
              />
            </div>

            {preview ? (
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full text-left text-[11.5px]">
                  <thead className="bg-wash/60 text-muted">
                    <tr>
                      {preview.header.map((h, i) => (
                        <th key={i} className="whitespace-nowrap px-3 py-2 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row, ri) => (
                      <tr key={ri} className="border-t border-line">
                        {preview.header.map((_, ci) => (
                          <td key={ci} className="whitespace-nowrap px-3 py-1.5 text-muted">
                            {row[ci] || "—"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {preview.total > preview.rows.length ? (
                  <p className="border-t border-line bg-wash/40 px-3 py-1.5 text-[11px] text-muted">
                    Showing first {preview.rows.length} of {preview.total} rows
                  </p>
                ) : null}
              </div>
            ) : null}

            {error ? (
              <p className="rounded-lg border border-red-200 bg-danger-soft px-3 py-2 text-[12px] text-danger">
                {error}
              </p>
            ) : null}
          </>
        )}
      </div>
    </Modal>
  );
}
