import { getClient, ready } from "./db";
import { HttpError } from "./errors";
import { parseCsv, normalizePhone } from "./csv";
import type { InValue } from "@libsql/client";
import {
  DEPARTMENTS,
  LEAD_SOURCES,
  LEAD_STATUSES,
  FOLLOW_UP_STATUSES,
  TASK_STATUSES,
  PRIORITIES,
  type ActivityItem,
  type DashboardData,
  type FollowUp,
  type FollowUpStatus,
  type ImportResult,
  type Lead,
  type LeadStatus,
  type Patient,
  type PatientDetail,
  type Priority,
  type ReportsData,
  type Staff,
  type Task,
  type TaskStatus,
} from "./types";

const nowIso = () => new Date().toISOString();

async function all<T>(sql: string, args: InValue[] = []): Promise<T[]> {
  await ready();
  const result = await getClient().execute({ sql, args });
  return result.rows.map((row) => ({ ...row })) as unknown as T[];
}

async function first<T>(sql: string, args: InValue[] = []): Promise<T | null> {
  const rows = await all<T>(sql, args);
  return rows[0] ?? null;
}

async function run(
  sql: string,
  args: InValue[] = []
): Promise<{ lastInsertRowid: number; rowsAffected: number }> {
  await ready();
  const result = await getClient().execute({ sql, args });
  return {
    lastInsertRowid: Number(result.lastInsertRowid ?? 0),
    rowsAffected: result.rowsAffected,
  };
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function endOfToday() {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d.toISOString();
}

function text(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v).trim();
}

function nullableText(v: unknown): string | null {
  const t = text(v);
  return t.length > 0 ? t : null;
}

function optId(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function parseLeadStatus(v: unknown): LeadStatus {
  const s = text(v).toLowerCase();
  return (LEAD_STATUSES as string[]).includes(s) ? (s as LeadStatus) : "new";
}

function parseSource(v: unknown): string {
  const s = text(v);
  if (!s) return "Walk-in";
  const match = LEAD_SOURCES.find((x) => x.toLowerCase() === s.toLowerCase());
  return match ?? "Walk-in";
}

function parseDepartment(v: unknown): string | null {
  const s = text(v);
  if (!s) return null;
  const match = DEPARTMENTS.find((d) => d.toLowerCase() === s.toLowerCase());
  return match ?? null;
}

function parseFollowUpStatus(v: unknown): FollowUpStatus {
  const s = text(v).toLowerCase();
  if (!(FOLLOW_UP_STATUSES as string[]).includes(s)) {
    throw new HttpError(400, "Invalid follow-up status");
  }
  return s as FollowUpStatus;
}

function parseTaskStatus(v: unknown): TaskStatus {
  const s = text(v).toLowerCase();
  if (!(TASK_STATUSES as string[]).includes(s)) {
    throw new HttpError(400, "Invalid task status");
  }
  return s as TaskStatus;
}

function parsePriority(v: unknown): Priority {
  const s = text(v).toLowerCase();
  if (!(PRIORITIES as string[]).includes(s)) {
    throw new HttpError(400, "Invalid priority");
  }
  return s as Priority;
}

function parseGender(v: unknown): string | null {
  const s = text(v);
  if (!s) return null;
  if (!["Male", "Female", "Other"].includes(s)) throw new HttpError(400, "Invalid gender");
  return s;
}

function isValidDate(v: string): boolean {
  return v.length > 0 && !Number.isNaN(new Date(v).getTime());
}

export async function logActivity(
  entity_type: ActivityItem["entity_type"],
  entity_id: number,
  action: string,
  meta?: Record<string, unknown>
) {
  await run(
    "INSERT INTO activity_log (entity_type, entity_id, action, meta, created_at) VALUES (?, ?, ?, ?, ?)",
    [entity_type, entity_id, action, meta ? JSON.stringify(meta) : null, nowIso()]
  );
}

function mapActivity(row: Record<string, unknown>): ActivityItem {
  let meta: Record<string, unknown> | null = null;
  if (typeof row.meta === "string" && row.meta.length > 0) {
    try {
      meta = JSON.parse(row.meta) as Record<string, unknown>;
    } catch {
      meta = null;
    }
  }
  const subject =
    (meta && typeof meta.name === "string" && meta.name) ||
    (meta && typeof meta.title === "string" && meta.title) ||
    "";
  return {
    id: Number(row.id),
    entity_type: row.entity_type as ActivityItem["entity_type"],
    entity_id: Number(row.entity_id),
    action: String(row.action),
    meta,
    subject: typeof subject === "string" ? subject : "",
    created_at: String(row.created_at),
  };
}

export async function listStaff(): Promise<Staff[]> {
  return all<Staff>(
    `SELECT * FROM staff
     ORDER BY CASE role WHEN 'Doctor' THEN 0 WHEN 'Front Desk' THEN 1 WHEN 'Nurse' THEN 2 ELSE 3 END, id`
  );
}

async function ensureStaff(id: number | null) {
  if (id === null) return;
  const row = await first<{ id: number }>("SELECT id FROM staff WHERE id = ?", [id]);
  if (!row) throw new HttpError(400, "Selected staff member does not exist");
}

/* ------------------------------------------------------------------ Leads */

export async function listLeads(
  filters: { search?: string; status?: string; source?: string } = {}
): Promise<Lead[]> {
  const rows = await all<Lead>("SELECT * FROM leads ORDER BY created_at DESC, id DESC");
  const search = (filters.search ?? "").trim().toLowerCase();
  return rows.filter((l) => {
    if (filters.status && l.status !== filters.status) return false;
    if (filters.source && l.source !== filters.source) return false;
    if (search) {
      const hay = `${l.name} ${l.phone} ${l.whatsapp ?? ""} ${l.email ?? ""} ${l.department ?? ""} ${l.source} ${l.notes ?? ""}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });
}

export async function getLead(id: number): Promise<Lead | null> {
  return first<Lead>("SELECT * FROM leads WHERE id = ?", [id]);
}

export async function createLead(input: Record<string, unknown>): Promise<Lead> {
  const name = text(input.name);
  const phone = text(input.phone);
  if (!name) throw new HttpError(400, "Name is required");
  if (!phone) throw new HttpError(400, "Phone is required");
  if (normalizePhone(phone).length < 10) throw new HttpError(400, "Phone must have at least 10 digits");
  const status = parseLeadStatus(input.status);
  if (status === "converted") throw new HttpError(400, "New leads cannot start as converted");
  const ts = nowIso();
  const res = await run(
    `INSERT INTO leads (name, phone, whatsapp, email, department, source, status, notes, converted_patient_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
    [
      name,
      phone,
      nullableText(input.whatsapp),
      nullableText(input.email),
      parseDepartment(input.department),
      parseSource(input.source),
      status,
      nullableText(input.notes),
      ts,
      ts,
    ]
  );
  const id = res.lastInsertRowid;
  await logActivity("lead", id, "created", { name });
  return (await getLead(id))!;
}

export async function updateLead(id: number, patch: Record<string, unknown>): Promise<Lead> {
  const existing = await getLead(id);
  if (!existing) throw new HttpError(404, "Lead not found");

  const name = patch.name !== undefined ? text(patch.name) : existing.name;
  if (!name) throw new HttpError(400, "Name is required");
  const phone = patch.phone !== undefined ? text(patch.phone) : existing.phone;
  if (!phone) throw new HttpError(400, "Phone is required");
  if (normalizePhone(phone).length < 10) throw new HttpError(400, "Phone must have at least 10 digits");

  let status = existing.status;
  if (patch.status !== undefined) {
    const next = parseLeadStatus(patch.status);
    if (patch.status !== existing.status) {
      if (next === "converted" && !existing.converted_patient_id) {
        throw new HttpError(400, "Use 'Convert to patient' to convert a lead");
      }
      if (existing.status === "converted" && next !== "converted") {
        throw new HttpError(400, "Converted leads keep their status");
      }
    }
    status = existing.converted_patient_id ? "converted" : next;
  }

  const whatsapp = patch.whatsapp !== undefined ? nullableText(patch.whatsapp) : existing.whatsapp;
  const email = patch.email !== undefined ? nullableText(patch.email) : existing.email;
  const department =
    patch.department !== undefined ? parseDepartment(patch.department) : existing.department;
  const source = patch.source !== undefined ? parseSource(patch.source) : existing.source;
  const notes = patch.notes !== undefined ? nullableText(patch.notes) : existing.notes;

  await run(
    `UPDATE leads SET name = ?, phone = ?, whatsapp = ?, email = ?, department = ?, source = ?, status = ?, notes = ?, updated_at = ? WHERE id = ?`,
    [name, phone, whatsapp, email, department, source, status, notes, nowIso(), id]
  );
  await logActivity("lead", id, "updated", { name });
  return (await getLead(id))!;
}

export async function deleteLead(id: number): Promise<void> {
  const existing = await getLead(id);
  if (!existing) throw new HttpError(404, "Lead not found");
  await run("DELETE FROM leads WHERE id = ?", [id]);
  await logActivity("lead", id, "deleted", { name: existing.name });
}

export async function convertLead(id: number): Promise<Patient> {
  const lead = await getLead(id);
  if (!lead) throw new HttpError(404, "Lead not found");
  if (lead.status === "lost") throw new HttpError(400, "Lost leads cannot be converted");
  if (lead.converted_patient_id) {
    const existing = await getPatientRow(lead.converted_patient_id);
    if (existing) return existing;
  }
  const ts = nowIso();
  const res = await run(
    `INSERT INTO patients (name, phone, whatsapp, email, department, dob, gender, address, blood_group, primary_doctor_id, medical_notes, source_lead_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, NULL, ?, ?, ?, ?)`,
    [lead.name, lead.phone, lead.whatsapp, lead.email, lead.department, lead.notes, lead.id, ts, ts]
  );
  const patientId = res.lastInsertRowid;
  await run(
    "UPDATE leads SET status = 'converted', converted_patient_id = ?, updated_at = ? WHERE id = ?",
    [patientId, ts, id]
  );
  await logActivity("lead", id, "converted", { name: lead.name });
  await logActivity("patient", patientId, "created", { name: lead.name });
  return (await getPatientRow(patientId))!;
}

export async function importLeads(csvText: string): Promise<ImportResult> {
  if (!csvText || !csvText.trim()) throw new HttpError(400, "CSV content is empty");
  const rows = parseCsv(csvText);
  if (rows.length < 2) {
    throw new HttpError(400, "CSV needs a header row and at least one lead");
  }
  const header = rows[0].map((h) => h.toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const iName = col("name");
  const iPhone = col("phone");
  if (iName < 0 || iPhone < 0) {
    throw new HttpError(400, "CSV must include 'name' and 'phone' columns");
  }
  const iWhatsapp = col("whatsapp");
  const iEmail = col("email");
  const iDepartment = col("department");
  const iSource = col("source");
  const iStatus = col("status");
  const iNotes = col("notes");

  const existingRows = await all<{ phone: string }>("SELECT phone FROM leads");
  const existing = new Set(existingRows.map((r) => normalizePhone(r.phone)));
  const errors: string[] = [];
  let imported = 0;
  let skipped = 0;

  const entries = rows.slice(1);
  for (let i = 0; i < entries.length; i++) {
    const row = entries[i];
    const rowNo = i + 2;
    const cell = (idx: number) => (idx >= 0 ? (row[idx] ?? "").trim() : "");
    const name = cell(iName);
    const phone = cell(iPhone);
    if (!name || !phone) {
      skipped++;
      errors.push(`Row ${rowNo}: missing name or phone`);
      continue;
    }
    const norm = normalizePhone(phone);
    if (norm.length < 10) {
      skipped++;
      errors.push(`Row ${rowNo}: phone "${phone}" is not valid`);
      continue;
    }
    if (existing.has(norm)) {
      skipped++;
      errors.push(`Row ${rowNo}: duplicate phone ${phone}`);
      continue;
    }
    const rawStatus = cell(iStatus).toLowerCase();
    const status: LeadStatus = ["new", "contacted", "qualified", "lost"].includes(rawStatus)
      ? (rawStatus as LeadStatus)
      : "new";
    const ts = nowIso();
    const res = await run(
      `INSERT INTO leads (name, phone, whatsapp, email, department, source, status, notes, converted_patient_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
      [
        name,
        phone,
        cell(iWhatsapp) || null,
        cell(iEmail) || null,
        parseDepartment(cell(iDepartment)),
        parseSource(cell(iSource)),
        status,
        cell(iNotes) || null,
        ts,
        ts,
      ]
    );
    existing.add(norm);
    imported++;
    await logActivity("lead", res.lastInsertRowid, "imported", { name });
  }
  return { imported, skipped, errors };
}

/* --------------------------------------------------------------- Patients */

const PATIENT_SELECT = `
  SELECT p.*, s.name AS primary_doctor_name,
    (SELECT COUNT(*) FROM follow_ups f WHERE f.patient_id = p.id AND f.status = 'pending') AS open_follow_ups,
    (SELECT COUNT(*) FROM tasks t WHERE t.patient_id = p.id AND t.status != 'done') AS open_tasks
  FROM patients p
  LEFT JOIN staff s ON s.id = p.primary_doctor_id
`;

async function getPatientRow(id: number): Promise<Patient | null> {
  const row = await first<Patient>(`${PATIENT_SELECT} WHERE p.id = ?`, [id]);
  if (!row) return null;
  return {
    ...row,
    id: Number(row.id),
    primary_doctor_id: row.primary_doctor_id === null ? null : Number(row.primary_doctor_id),
  };
}

export async function listPatients(search?: string): Promise<Patient[]> {
  const rows = await all<Patient>(`${PATIENT_SELECT} ORDER BY p.created_at DESC, p.id DESC`);
  const q = (search ?? "").trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((p) =>
    `${p.name} ${p.phone} ${p.whatsapp ?? ""} ${p.email ?? ""} ${p.department ?? ""} ${p.primary_doctor_name ?? ""}`
      .toLowerCase()
      .includes(q)
  );
}

export async function createPatient(input: Record<string, unknown>): Promise<Patient> {
  const name = text(input.name);
  const phone = text(input.phone);
  if (!name) throw new HttpError(400, "Name is required");
  if (!phone) throw new HttpError(400, "Phone is required");
  if (normalizePhone(phone).length < 10) throw new HttpError(400, "Phone must have at least 10 digits");
  const doctorId = optId(input.primary_doctor_id);
  await ensureStaff(doctorId);
  const gender = parseGender(input.gender);
  const dob = nullableText(input.dob);
  if (dob && !isValidDate(dob)) throw new HttpError(400, "Date of birth is invalid");
  const ts = nowIso();
  const res = await run(
    `INSERT INTO patients (name, phone, whatsapp, email, department, dob, gender, address, blood_group, primary_doctor_id, medical_notes, source_lead_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
    [
      name,
      phone,
      nullableText(input.whatsapp),
      nullableText(input.email),
      parseDepartment(input.department),
      dob,
      gender,
      nullableText(input.address),
      nullableText(input.blood_group),
      doctorId,
      nullableText(input.medical_notes),
      ts,
      ts,
    ]
  );
  const id = res.lastInsertRowid;
  await logActivity("patient", id, "created", { name });
  return (await getPatientRow(id))!;
}

export async function updatePatient(id: number, patch: Record<string, unknown>): Promise<Patient> {
  const existing = await getPatientRow(id);
  if (!existing) throw new HttpError(404, "Patient not found");

  const name = patch.name !== undefined ? text(patch.name) : existing.name;
  if (!name) throw new HttpError(400, "Name is required");
  const phone = patch.phone !== undefined ? text(patch.phone) : existing.phone;
  if (!phone) throw new HttpError(400, "Phone is required");
  if (normalizePhone(phone).length < 10) throw new HttpError(400, "Phone must have at least 10 digits");

  const whatsapp = patch.whatsapp !== undefined ? nullableText(patch.whatsapp) : existing.whatsapp;
  const email = patch.email !== undefined ? nullableText(patch.email) : existing.email;
  const department =
    patch.department !== undefined ? parseDepartment(patch.department) : existing.department;
  const dob = patch.dob !== undefined ? nullableText(patch.dob) : existing.dob;
  if (dob && !isValidDate(dob)) throw new HttpError(400, "Date of birth is invalid");
  const gender = patch.gender !== undefined ? parseGender(patch.gender) : existing.gender;
  const address = patch.address !== undefined ? nullableText(patch.address) : existing.address;
  const bloodGroup = patch.blood_group !== undefined ? nullableText(patch.blood_group) : existing.blood_group;
  const doctorId =
    patch.primary_doctor_id !== undefined ? optId(patch.primary_doctor_id) : existing.primary_doctor_id;
  await ensureStaff(doctorId);
  const notes = patch.medical_notes !== undefined ? nullableText(patch.medical_notes) : existing.medical_notes;

  await run(
    `UPDATE patients SET name = ?, phone = ?, whatsapp = ?, email = ?, department = ?, dob = ?, gender = ?, address = ?, blood_group = ?,
     primary_doctor_id = ?, medical_notes = ?, updated_at = ? WHERE id = ?`,
    [name, phone, whatsapp, email, department, dob, gender, address, bloodGroup, doctorId, notes, nowIso(), id]
  );
  await logActivity("patient", id, "updated", { name });
  return (await getPatientRow(id))!;
}

export async function deletePatient(id: number): Promise<void> {
  const existing = await getPatientRow(id);
  if (!existing) throw new HttpError(404, "Patient not found");
  await logActivity("patient", id, "deleted", { name: existing.name });
  await run("DELETE FROM patients WHERE id = ?", [id]);
}

export async function getPatientDetail(id: number): Promise<PatientDetail | null> {
  const patient = await getPatientRow(id);
  if (!patient) return null;
  const [follow_ups, tasks, activity] = await Promise.all([
    listFollowUps({ patient_id: id }),
    listTasks({ patient_id: id }),
    listActivity(50, "patient", id),
  ]);
  return { patient, follow_ups, tasks, activity };
}

/* -------------------------------------------------------------- Follow-ups */

const FOLLOWUP_SELECT = `
  SELECT f.*, l.name AS lead_name, p.name AS patient_name, s.name AS assignee_name
  FROM follow_ups f
  LEFT JOIN leads l ON l.id = f.lead_id
  LEFT JOIN patients p ON p.id = f.patient_id
  LEFT JOIN staff s ON s.id = f.assigned_to
`;

function mapFollowUp(row: Record<string, unknown>): FollowUp {
  const f = row as unknown as FollowUp;
  return {
    ...f,
    id: Number(f.id),
    lead_id: f.lead_id === null ? null : Number(f.lead_id),
    patient_id: f.patient_id === null ? null : Number(f.patient_id),
    assigned_to: f.assigned_to === null ? null : Number(f.assigned_to),
    is_overdue: f.status === "pending" && new Date(f.due_at).getTime() < Date.now(),
  };
}

async function getFollowUpRow(id: number): Promise<FollowUp | null> {
  const row = await first<Record<string, unknown>>(`${FOLLOWUP_SELECT} WHERE f.id = ?`, [id]);
  return row ? mapFollowUp(row) : null;
}

export interface FollowUpFilters {
  status?: string;
  scope?: string;
  assigned_to?: number | null;
  patient_id?: number | null;
  lead_id?: number | null;
}

export async function listFollowUps(filters: FollowUpFilters = {}): Promise<FollowUp[]> {
  const raw = await all<Record<string, unknown>>(`${FOLLOWUP_SELECT} ORDER BY f.due_at ASC, f.id ASC`);
  let rows = raw.map(mapFollowUp);

  const now = Date.now();
  const startDay = startOfToday();
  const endDay = endOfToday();

  if (filters.status) rows = rows.filter((r) => r.status === filters.status);
  if (filters.assigned_to) rows = rows.filter((r) => r.assigned_to === filters.assigned_to);
  if (filters.patient_id) rows = rows.filter((r) => r.patient_id === filters.patient_id);
  if (filters.lead_id) rows = rows.filter((r) => r.lead_id === filters.lead_id);

  const scope = filters.scope ?? "all";
  if (scope === "overdue") {
    rows = rows.filter((r) => r.status === "pending" && new Date(r.due_at).getTime() < now);
  } else if (scope === "today") {
    rows = rows.filter(
      (r) => r.status === "pending" && r.due_at >= startDay && r.due_at <= endDay
    );
  } else if (scope === "upcoming") {
    rows = rows.filter((r) => r.status === "pending" && r.due_at > endDay);
  } else if (scope === "completed") {
    rows = rows.filter((r) => r.status === "done");
    rows.sort((a, b) => (b.completed_at ?? b.due_at).localeCompare(a.completed_at ?? a.due_at));
  }
  return rows;
}

async function validateFollowUpLinks(leadId: number | null, patientId: number | null) {
  if (!leadId && !patientId) throw new HttpError(400, "Link the follow-up to a lead or a patient");
  if (leadId && !(await first("SELECT id FROM leads WHERE id = ?", [leadId]))) {
    throw new HttpError(400, "Selected lead does not exist");
  }
  if (patientId && !(await first("SELECT id FROM patients WHERE id = ?", [patientId]))) {
    throw new HttpError(400, "Selected patient does not exist");
  }
}

export async function createFollowUp(input: Record<string, unknown>): Promise<FollowUp> {
  const title = text(input.title);
  if (!title) throw new HttpError(400, "Title is required");
  const dueAt = text(input.due_at);
  if (!isValidDate(dueAt)) throw new HttpError(400, "A valid due date and time is required");
  const leadId = optId(input.lead_id);
  const patientId = optId(input.patient_id);
  await validateFollowUpLinks(leadId, patientId);
  const assignee = optId(input.assigned_to);
  await ensureStaff(assignee);
  const status = input.status !== undefined ? parseFollowUpStatus(input.status) : "pending";
  const ts = nowIso();
  const res = await run(
    `INSERT INTO follow_ups (title, notes, lead_id, patient_id, assigned_to, due_at, status, completed_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      title,
      nullableText(input.notes),
      leadId,
      patientId,
      assignee,
      new Date(dueAt).toISOString(),
      status,
      status === "done" ? ts : null,
      ts,
    ]
  );
  const id = res.lastInsertRowid;
  await logActivity("follow_up", id, "created", { name: title });
  return (await getFollowUpRow(id))!;
}

export async function updateFollowUp(id: number, patch: Record<string, unknown>): Promise<FollowUp> {
  const existing = await getFollowUpRow(id);
  if (!existing) throw new HttpError(404, "Follow-up not found");

  const title = patch.title !== undefined ? text(patch.title) : existing.title;
  if (!title) throw new HttpError(400, "Title is required");
  const notes = patch.notes !== undefined ? nullableText(patch.notes) : existing.notes;
  const leadId = patch.lead_id !== undefined ? optId(patch.lead_id) : existing.lead_id;
  const patientId = patch.patient_id !== undefined ? optId(patch.patient_id) : existing.patient_id;
  await validateFollowUpLinks(leadId, patientId);
  const assignee = patch.assigned_to !== undefined ? optId(patch.assigned_to) : existing.assigned_to;
  await ensureStaff(assignee);
  const dueAt = patch.due_at !== undefined ? text(patch.due_at) : existing.due_at;
  if (!isValidDate(dueAt)) throw new HttpError(400, "A valid due date and time is required");
  const status = patch.status !== undefined ? parseFollowUpStatus(patch.status) : existing.status;
  let completedAt = existing.completed_at;
  if (status === "done" && existing.status !== "done") completedAt = nowIso();
  if (status !== "done") completedAt = null;

  await run(
    `UPDATE follow_ups SET title = ?, notes = ?, lead_id = ?, patient_id = ?, assigned_to = ?, due_at = ?, status = ?, completed_at = ? WHERE id = ?`,
    [
      title,
      notes,
      leadId,
      patientId,
      assignee,
      new Date(dueAt).toISOString(),
      status,
      completedAt,
      id,
    ]
  );
  await logActivity(
    "follow_up",
    id,
    status === "done" && existing.status !== "done" ? "completed" : "updated",
    { name: title }
  );
  return (await getFollowUpRow(id))!;
}

export async function deleteFollowUp(id: number): Promise<void> {
  const existing = await getFollowUpRow(id);
  if (!existing) throw new HttpError(404, "Follow-up not found");
  await logActivity("follow_up", id, "deleted", { name: existing.title });
  await run("DELETE FROM follow_ups WHERE id = ?", [id]);
}

/* ------------------------------------------------------------------ Tasks */

const TASK_SELECT = `
  SELECT t.*, l.name AS lead_name, p.name AS patient_name, s.name AS assignee_name
  FROM tasks t
  LEFT JOIN leads l ON l.id = t.lead_id
  LEFT JOIN patients p ON p.id = t.patient_id
  LEFT JOIN staff s ON s.id = t.assigned_to
`;

function mapTask(row: Record<string, unknown>): Task {
  const t = row as unknown as Task;
  return {
    ...t,
    id: Number(t.id),
    lead_id: t.lead_id === null ? null : Number(t.lead_id),
    patient_id: t.patient_id === null ? null : Number(t.patient_id),
    assigned_to: t.assigned_to === null ? null : Number(t.assigned_to),
    is_overdue:
      t.status !== "done" && t.due_at !== null && new Date(t.due_at).getTime() < Date.now(),
  };
}

async function getTaskRow(id: number): Promise<Task | null> {
  const row = await first<Record<string, unknown>>(`${TASK_SELECT} WHERE t.id = ?`, [id]);
  return row ? mapTask(row) : null;
}

export interface TaskFilters {
  status?: string;
  priority?: string;
  assigned_to?: number | null;
  patient_id?: number | null;
  lead_id?: number | null;
}

export async function listTasks(filters: TaskFilters = {}): Promise<Task[]> {
  const raw = await all<Record<string, unknown>>(
    `${TASK_SELECT}
     ORDER BY CASE t.status WHEN 'done' THEN 1 ELSE 0 END,
              CASE WHEN t.due_at IS NULL THEN 1 ELSE 0 END,
              t.due_at ASC, t.id DESC`
  );
  let rows = raw.map(mapTask);

  if (filters.status) rows = rows.filter((t) => t.status === filters.status);
  if (filters.priority) rows = rows.filter((t) => t.priority === filters.priority);
  if (filters.assigned_to) rows = rows.filter((t) => t.assigned_to === filters.assigned_to);
  if (filters.patient_id) rows = rows.filter((t) => t.patient_id === filters.patient_id);
  if (filters.lead_id) rows = rows.filter((t) => t.lead_id === filters.lead_id);
  return rows;
}

async function validateTaskLinks(leadId: number | null, patientId: number | null) {
  if (leadId && !(await first("SELECT id FROM leads WHERE id = ?", [leadId]))) {
    throw new HttpError(400, "Selected lead does not exist");
  }
  if (patientId && !(await first("SELECT id FROM patients WHERE id = ?", [patientId]))) {
    throw new HttpError(400, "Selected patient does not exist");
  }
}

export async function createTask(input: Record<string, unknown>): Promise<Task> {
  const title = text(input.title);
  if (!title) throw new HttpError(400, "Title is required");
  const leadId = optId(input.lead_id);
  const patientId = optId(input.patient_id);
  await validateTaskLinks(leadId, patientId);
  const assignee = optId(input.assigned_to);
  await ensureStaff(assignee);
  const priority = input.priority !== undefined ? parsePriority(input.priority) : "medium";
  const status = input.status !== undefined ? parseTaskStatus(input.status) : "todo";
  const dueRaw = nullableText(input.due_at);
  if (dueRaw && !isValidDate(dueRaw)) throw new HttpError(400, "Due date is invalid");
  const ts = nowIso();
  const res = await run(
    `INSERT INTO tasks (title, description, lead_id, patient_id, assigned_to, priority, status, due_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      title,
      nullableText(input.description),
      leadId,
      patientId,
      assignee,
      priority,
      status,
      dueRaw ? new Date(dueRaw).toISOString() : null,
      ts,
      ts,
    ]
  );
  const id = res.lastInsertRowid;
  await logActivity("task", id, "created", { name: title });
  return (await getTaskRow(id))!;
}

export async function updateTask(id: number, patch: Record<string, unknown>): Promise<Task> {
  const existing = await getTaskRow(id);
  if (!existing) throw new HttpError(404, "Task not found");

  const title = patch.title !== undefined ? text(patch.title) : existing.title;
  if (!title) throw new HttpError(400, "Title is required");
  const description =
    patch.description !== undefined ? nullableText(patch.description) : existing.description;
  const leadId = patch.lead_id !== undefined ? optId(patch.lead_id) : existing.lead_id;
  const patientId = patch.patient_id !== undefined ? optId(patch.patient_id) : existing.patient_id;
  await validateTaskLinks(leadId, patientId);
  const assignee = patch.assigned_to !== undefined ? optId(patch.assigned_to) : existing.assigned_to;
  await ensureStaff(assignee);
  const priority = patch.priority !== undefined ? parsePriority(patch.priority) : existing.priority;
  const status = patch.status !== undefined ? parseTaskStatus(patch.status) : existing.status;
  const dueRaw = patch.due_at !== undefined ? nullableText(patch.due_at) : existing.due_at;
  if (dueRaw && !isValidDate(dueRaw)) throw new HttpError(400, "Due date is invalid");

  await run(
    `UPDATE tasks SET title = ?, description = ?, lead_id = ?, patient_id = ?, assigned_to = ?, priority = ?, status = ?, due_at = ?, updated_at = ? WHERE id = ?`,
    [
      title,
      description,
      leadId,
      patientId,
      assignee,
      priority,
      status,
      dueRaw ? new Date(dueRaw).toISOString() : null,
      nowIso(),
      id,
    ]
  );
  await logActivity(
    "task",
    id,
    status === "done" && existing.status !== "done" ? "completed" : "updated",
    { name: title }
  );
  return (await getTaskRow(id))!;
}

export async function deleteTask(id: number): Promise<void> {
  const existing = await getTaskRow(id);
  if (!existing) throw new HttpError(404, "Task not found");
  await logActivity("task", id, "deleted", { name: existing.title });
  await run("DELETE FROM tasks WHERE id = ?", [id]);
}

/* -------------------------------------------------------------- Dashboard */

export async function listActivity(
  limit: number,
  entityType?: string,
  entityId?: number
): Promise<ActivityItem[]> {
  let rows: Array<Record<string, unknown>>;
  if (entityType && entityId) {
    rows = await all<Record<string, unknown>>(
      "SELECT * FROM activity_log WHERE entity_type = ? AND entity_id = ? ORDER BY created_at DESC, id DESC LIMIT ?",
      [entityType, entityId, limit]
    );
  } else {
    rows = await all<Record<string, unknown>>(
      "SELECT * FROM activity_log ORDER BY created_at DESC, id DESC LIMIT ?",
      [limit]
    );
  }
  return rows.map(mapActivity);
}

export async function getDashboard(): Promise<DashboardData> {
  const pipeline: Record<LeadStatus, number> = {
    new: 0,
    contacted: 0,
    qualified: 0,
    converted: 0,
    lost: 0,
  };
  let leadsTotal = 0;
  const leadGroups = await all<{ status: LeadStatus; c: number }>(
    "SELECT status, COUNT(*) AS c FROM leads GROUP BY status"
  );
  for (const g of leadGroups) {
    const c = Number(g.c);
    if (g.status in pipeline) pipeline[g.status] = c;
    leadsTotal += c;
  }
  const patientCountRow = await first<{ c: number }>("SELECT COUNT(*) AS c FROM patients");
  const patientsTotal = Number(patientCountRow?.c ?? 0);

  const now = Date.now();
  const startDay = startOfToday();
  const endDay = endOfToday();
  const pendingFollowUps = await listFollowUps({ status: "pending" });
  const followupsOverdue = pendingFollowUps.filter(
    (f) => new Date(f.due_at).getTime() < now
  ).length;
  const followupsToday = pendingFollowUps.filter(
    (f) => f.due_at >= startDay && f.due_at <= endDay
  ).length;

  const allTasks = await listTasks();
  const openTasks = allTasks.filter((t) => t.status !== "done");
  const tasksOverdue = openTasks.filter((t) => t.is_overdue).length;

  const followups = pendingFollowUps
    .filter((f) => f.due_at <= endDay)
    .sort((a, b) => a.due_at.localeCompare(b.due_at))
    .slice(0, 10);

  const tasks = openTasks
    .sort((a, b) => {
      if (a.is_overdue !== b.is_overdue) return a.is_overdue ? -1 : 1;
      if (!a.due_at && !b.due_at) return a.id - b.id;
      if (!a.due_at) return 1;
      if (!b.due_at) return -1;
      return a.due_at.localeCompare(b.due_at);
    })
    .slice(0, 10);

  const recent_activity = await listActivity(10);

  return {
    leads_total: leadsTotal,
    leads_new: pipeline.new,
    patients_total: patientsTotal,
    followups_today: followupsToday,
    followups_overdue: followupsOverdue,
    tasks_open: openTasks.length,
    tasks_overdue: tasksOverdue,
    lead_pipeline: pipeline,
    followups,
    tasks,
    recent_activity,
  };
}

export async function getReportsData(): Promise<ReportsData> {
  const [leads, patients, follow_ups, tasks, staff] = await Promise.all([
    listLeads(),
    listPatients(),
    listFollowUps(),
    listTasks(),
    listStaff(),
  ]);
  return { leads, patients, follow_ups, tasks, staff };
}
