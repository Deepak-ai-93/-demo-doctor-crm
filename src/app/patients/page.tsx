"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  Eye,
  ListChecks,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { apiGet, apiSend } from "@/lib/api";
import type { Patient, Staff } from "@/lib/types";
import { ageFromDob, formatDate } from "@/lib/utils";
import {
  Avatar,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  IconButton,
  PageHeader,
  SearchInput,
  Skeleton,
  StatusPill,
} from "@/components/ui";
import { PatientFormModal } from "@/components/patient-form-modal";
import { useToast } from "@/components/toast";

export default function PatientsPage() {
  const { toast } = useToast();
  const router = useRouter();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Patient | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadPatients = useCallback(async () => {
    const data = await apiGet<Patient[]>("/api/patients");
    setPatients(data);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [patientData, staffData] = await Promise.all([
          apiGet<Patient[]>("/api/patients"),
          apiGet<Staff[]>("/api/staff"),
        ]);
        if (!active) return;
        setPatients(patientData);
        setStaff(staffData);
      } catch (e) {
        if (active) toast(e instanceof Error ? e.message : "Could not load patients", "error");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [toast]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) =>
      `${p.name} ${p.phone} ${p.whatsapp ?? ""} ${p.email ?? ""} ${p.department ?? ""} ${p.primary_doctor_name ?? ""} ${p.address ?? ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [patients, search]);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiSend(`/api/patients/${deleteTarget.id}`, "DELETE");
      toast(`Patient ${deleteTarget.name} deleted`);
      setDeleteTarget(null);
      await loadPatients();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not delete patient", "error");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="animate-rise-in">
      <PageHeader
        title="Patients"
        subtitle="Every patient record, follow-up and task in one place."
        actions={
          <Button
            icon={Plus}
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            Add patient
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search patients by name, phone, department or doctor"
          className="sm:max-w-sm"
        />
        {!loading ? (
          <p className="text-[12px] text-muted">
            {filtered.length} of {patients.length} patient{patients.length === 1 ? "" : "s"}
          </p>
        ) : null}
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
            icon={Users}
            title={patients.length === 0 ? "No patients yet" : "No patients match your search"}
            description={
              patients.length === 0
                ? "Add a patient record, or convert a qualified lead into a patient."
                : "Try a different name, phone number, or doctor."
            }
            action={
              patients.length === 0 ? (
                <Button
                  icon={Plus}
                  onClick={() => {
                    setEditing(null);
                    setFormOpen(true);
                  }}
                >
                  Add patient
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => setSearch("")}>
                  Clear search
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <>
          <Card className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-line bg-wash/60 text-[11.5px] font-semibold text-muted">
                    <th className="px-5 py-3">Patient</th>
                    <th className="px-4 py-3">Phone / WhatsApp</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Profile</th>
                    <th className="px-4 py-3">Primary doctor</th>
                    <th className="px-4 py-3">Open items</th>
                    <th className="px-4 py-3">Added</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => {
                    const age = ageFromDob(p.dob);
                    return (
                      <tr key={p.id} className="border-b border-line last:border-b-0 hover:bg-wash/40">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <Avatar name={p.name} size="sm" />
                            <div className="min-w-0">
                              <Link
                                href={`/patients/${p.id}`}
                                className="block truncate text-[13px] font-semibold text-ink hover:text-primary hover:underline"
                              >
                                {p.name}
                              </Link>
                              <p className="truncate text-[11.5px] text-muted">
                                {p.email || p.address || "No contact notes"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[12.5px] tabular-nums text-muted">
                          <p className="flex items-center gap-1.5">
                            <Phone className="h-3 w-3 text-faint" /> {p.phone}
                          </p>
                          {p.whatsapp ? (
                            <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px]">
                              <MessageCircle className="h-3 w-3 text-primary" /> {p.whatsapp}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          {p.department ? (
                            <span className="whitespace-nowrap rounded-md border border-primary/20 bg-primary-soft/60 px-2 py-0.5 text-[11.5px] font-medium text-primary-deep">
                              {p.department}
                            </span>
                          ) : (
                            <span className="text-[12px] text-faint">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[12px] text-muted">
                          {[p.gender, age !== null ? `${age} yrs` : null].filter(Boolean).join(" · ") || "—"}
                          {p.blood_group ? (
                            <span className="ml-2 rounded-md border border-line bg-wash/70 px-1.5 py-0.5 text-[10.5px] font-semibold text-muted">
                              {p.blood_group}
                            </span>
                          ) : null}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[12px] text-muted">
                          {p.primary_doctor_name ?? "—"}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            {(p.open_follow_ups ?? 0) > 0 ? (
                              <StatusPill tone="warning">
                                <CalendarClock className="h-3 w-3" /> {p.open_follow_ups}
                              </StatusPill>
                            ) : null}
                            {(p.open_tasks ?? 0) > 0 ? (
                              <StatusPill tone="info">
                                <ListChecks className="h-3 w-3" /> {p.open_tasks}
                              </StatusPill>
                            ) : null}
                            {(p.open_follow_ups ?? 0) === 0 && (p.open_tasks ?? 0) === 0 ? (
                              <span className="text-[12px] text-faint">None</span>
                            ) : null}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[12px] text-muted">
                          {formatDate(p.created_at)}
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <IconButton
                              icon={Eye}
                              label="Open patient record"
                              onClick={() => router.push(`/patients/${p.id}`)}
                            />
                            <IconButton
                              icon={Pencil}
                              label="Edit patient"
                              onClick={() => {
                                setEditing(p);
                                setFormOpen(true);
                              }}
                            />
                            <IconButton
                              icon={Trash2}
                              label="Delete patient"
                              tone="danger"
                              onClick={() => setDeleteTarget(p)}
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

          <div className="space-y-3 md:hidden">
            {filtered.map((p) => {
              const age = ageFromDob(p.dob);
              return (
                <Card key={p.id} className="p-4">
                  <div className="flex items-start gap-3">
                    <Avatar name={p.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/patients/${p.id}`}
                        className="block truncate text-[13.5px] font-semibold text-ink hover:text-primary"
                      >
                        {p.name}
                      </Link>
                      <p className="mt-0.5 flex items-center gap-1 text-[12px] text-muted">
                        <Phone className="h-3 w-3" /> {p.phone}
                      </p>
                      {p.whatsapp ? (
                        <p className="mt-0.5 flex items-center gap-1 text-[12px] text-muted">
                          <MessageCircle className="h-3 w-3 text-primary" /> {p.whatsapp}
                        </p>
                      ) : null}
                      {p.department ? (
                        <span className="mt-1.5 inline-block rounded-md border border-primary/20 bg-primary-soft/60 px-1.5 py-0.5 text-[10.5px] font-semibold text-primary-deep">
                          {p.department}
                        </span>
                      ) : null}
                    </div>
                    {p.blood_group ? (
                      <span className="rounded-md border border-line bg-wash/70 px-1.5 py-0.5 text-[10.5px] font-semibold text-muted">
                        {p.blood_group}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2.5 text-[12px] text-muted">
                    {[p.gender, age !== null ? `${age} yrs` : null, p.primary_doctor_name]
                      .filter(Boolean)
                      .join(" · ") || "No profile details"}
                  </p>
                  <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                    <div className="flex items-center gap-1.5">
                      {(p.open_follow_ups ?? 0) > 0 ? (
                        <StatusPill tone="warning">
                          <CalendarClock className="h-3 w-3" /> {p.open_follow_ups} follow-up
                        </StatusPill>
                      ) : null}
                      {(p.open_tasks ?? 0) > 0 ? (
                        <StatusPill tone="info">
                          <ListChecks className="h-3 w-3" /> {p.open_tasks} task
                        </StatusPill>
                      ) : null}
                      {(p.open_follow_ups ?? 0) === 0 && (p.open_tasks ?? 0) === 0 ? (
                        <span className="text-[11.5px] text-faint">No open items</span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1">
                      <IconButton
                        icon={Pencil}
                        label="Edit patient"
                        onClick={() => {
                          setEditing(p);
                          setFormOpen(true);
                        }}
                      />
                      <IconButton
                        icon={Trash2}
                        label="Delete patient"
                        tone="danger"
                        onClick={() => setDeleteTarget(p)}
                      />
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      <PatientFormModal
        open={formOpen}
        patient={editing}
        staff={staff}
        onClose={() => setFormOpen(false)}
        onSaved={async (saved, isNew) => {
          toast(isNew ? `Patient ${saved.name} added` : `Patient ${saved.name} updated`);
          setFormOpen(false);
          await loadPatients();
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete patient?"
        message={
          deleteTarget
            ? `${deleteTarget.name} and their follow-ups will be permanently removed. Linked tasks stay in the task list without a patient.`
            : ""
        }
        confirmLabel="Delete patient"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
