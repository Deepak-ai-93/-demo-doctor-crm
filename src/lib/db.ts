import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS staff (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Staff',
  email TEXT,
  phone TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  source TEXT NOT NULL DEFAULT 'Walk-in',
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new','contacted','qualified','converted','lost')),
  notes TEXT,
  converted_patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_phone ON leads(phone);

CREATE TABLE IF NOT EXISTS patients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  dob TEXT,
  gender TEXT CHECK (gender IN ('Male','Female','Other') OR gender IS NULL),
  address TEXT,
  blood_group TEXT,
  primary_doctor_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  medical_notes TEXT,
  source_lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_patients_name ON patients(name);

CREATE TABLE IF NOT EXISTS follow_ups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  notes TEXT,
  lead_id INTEGER REFERENCES leads(id) ON DELETE CASCADE,
  patient_id INTEGER REFERENCES patients(id) ON DELETE CASCADE,
  assigned_to INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  due_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','done','cancelled')),
  completed_at TEXT,
  created_at TEXT NOT NULL,
  CHECK (lead_id IS NOT NULL OR patient_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_followups_due ON follow_ups(due_at);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT,
  lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
  patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
  assigned_to INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  priority TEXT NOT NULL DEFAULT 'medium'
    CHECK (priority IN ('low','medium','high')),
  status TEXT NOT NULL DEFAULT 'todo'
    CHECK (status IN ('todo','in_progress','done')),
  due_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);

CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  action TEXT NOT NULL,
  meta TEXT,
  created_at TEXT NOT NULL
);
`;

const globalForDb = globalThis as unknown as { __crmDb?: Database.Database };

export function getDb(): Database.Database {
  if (globalForDb.__crmDb) return globalForDb.__crmDb;
  const dataDir = path.join(process.cwd(), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new Database(path.join(dataDir, "crm.sqlite"));
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);
  seedIfEmpty(db);
  globalForDb.__crmDb = db;
  return db;
}

export function resetDemo() {
  const db = getDb();
  db.pragma("foreign_keys = OFF");
  const tables = ["activity_log", "tasks", "follow_ups", "patients", "leads", "staff"];
  const tx = db.transaction(() => {
    for (const t of tables) db.prepare(`DELETE FROM ${t}`).run();
    db.prepare(`DELETE FROM sqlite_sequence`).run();
  });
  tx();
  db.pragma("foreign_keys = ON");
  seed(db);
}

function hoursAgo(h: number) {
  return new Date(Date.now() - h * 3_600_000).toISOString();
}

function at(daysOffset: number, hour: number, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function seedIfEmpty(db: Database.Database) {
  const row = db.prepare("SELECT COUNT(*) AS count FROM staff").get() as { count: number };
  if (row.count === 0) seed(db);
}

function seed(db: Database.Database) {
  const now = new Date().toISOString();

  const insertStaff = db.prepare(
    "INSERT INTO staff (name, role, email, phone, created_at) VALUES (?, ?, ?, ?, ?)"
  );
  const staffRows: Array<[string, string, string, string]> = [
    ["Dr. Anjali Deshmukh", "Doctor", "anjali@sanjeevani.clinic", "9820011001"],
    ["Dr. Vikram Rao", "Doctor", "vikram@sanjeevani.clinic", "9820011002"],
    ["Priya Nair", "Front Desk", "priya@sanjeevani.clinic", "9820011003"],
    ["Suresh Patil", "Nurse", "suresh@sanjeevani.clinic", "9820011004"],
  ];
  for (const s of staffRows) insertStaff.run(s[0], s[1], s[2], s[3], now);

  const insertPatient = db.prepare(
    `INSERT INTO patients (name, phone, email, dob, gender, address, blood_group, primary_doctor_id, medical_notes, source_lead_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
  );
  const patientRows: Array<[string, string, string, string, string, string, string, number, string, number]> = [
    ["Meera Iyer", "9820011223", "meera.iyer@example.com", "1988-04-12", "Female", "12 Rose Villa, Bandra West, Mumbai", "B+", 1, "Type 2 diabetes, on metformin. Quarterly HbA1c review.", -40],
    ["Rahul Verma", "9833442211", "rahul.verma@example.com", "1979-09-03", "Male", "44 Lake View, Powai, Mumbai", "O+", 2, "Hypertension, BP monitoring twice a week.", -55],
    ["Ananya Singh", "9845567788", "ananya.singh@example.com", "1995-12-21", "Female", "7 Palm Grove, Andheri East, Mumbai", "A+", 1, "Seasonal asthma. Inhaler prescribed.", -48],
    ["Yusuf Ali", "9867712340", "yusuf.ali@example.com", "1969-06-18", "Male", "22 Marine Drive, Mumbai", "B+", 2, "Post-op knee replacement physiotherapy.", -35],
    ["Pooja Joshi", "9820099887", "pooja.joshi@example.com", "1992-02-08", "Female", "501 Silver Heights, Thane", "O-", 1, "Migraine follow-up, maintaining trigger diary.", -30],
    ["Karthik Nair", "9876654321", "karthik.nair@example.com", "1984-11-30", "Male", "18 Green Park, Navi Mumbai", "A+", 2, "Annual health checkup.", -22],
    ["Neha Kulkarni", "9812345678", "neha.kulkarni@example.com", "1999-07-14", "Female", "9 Shivaji Nagar, Pune", "AB+", 1, "Thyroid profile borderline. Recheck in 6 weeks.", -14],
    ["Sanjay Patel", "9899887766", "sanjay.patel@example.com", "1974-03-27", "Male", "33 Ashok Vihar, Nashik", "O+", 2, "Vitamin D deficiency.", -9],
  ];
  const patientIds: number[] = [];
  patientRows.forEach((p) => {
    const created = at(p[9], 10, 15);
    const res = insertPatient.run(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8], created, created);
    patientIds.push(Number(res.lastInsertRowid));
  });

  const insertLead = db.prepare(
    `INSERT INTO leads (name, phone, email, source, status, notes, converted_patient_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  type LeadSeed = [string, string, string, string, string, string, number | null, string];
  const leadRows: LeadSeed[] = [
    ["Rohan Sharma", "9876543210", "rohan.sharma@example.com", "Website", "qualified", "Knee pain, wants appointment this week.", null, at(-1, 9, 30)],
    ["Sneha Kulkarni", "9812345670", "sneha.k@example.com", "Referral", "new", "Referred by Ananya Singh.", null, at(-1, 11, 10)],
    ["Imran Sheikh", "9922334455", "imran.sheikh@example.com", "Phone", "new", "Inquired about diabetes screening.", null, at(-2, 14, 0)],
    ["Kavya Reddy", "9845098450", "kavya.reddy@example.com", "Social", "contacted", "Saw clinic post on Instagram.", null, at(-3, 10, 20)],
    ["Arjun Mehta", "9833221100", "arjun.mehta@example.com", "Walk-in", "new", "Walked in for BP check.", null, at(-4, 16, 5)],
    ["Divya Pillai", "9892012345", "divya.pillai@example.com", "Website", "contacted", "Requested skin allergy consult.", null, at(-5, 12, 45)],
    ["Manoj Gupta", "9867001122", "manoj.gupta@example.com", "Camp", "new", "Health camp at Tech Park.", null, at(-6, 11, 30)],
    ["Fatima Khan", "9820887766", "fatima.khan@example.com", "Referral", "qualified", "Referred by Dr. Rane for second opinion.", null, at(-8, 15, 0)],
    ["Deepak Joshi", "9811223344", "deepak.joshi@example.com", "Phone", "contacted", "Asked about physiotherapy slots.", null, at(-10, 13, 15)],
    ["Ritu Agarwal", "9855667788", "ritu.agarwal@example.com", "Website", "lost", "Chose another clinic closer to home.", null, at(-18, 10, 0)],
    ["Meera Iyer", "9820011223", "meera.iyer@example.com", "Website", "converted", "Diabetes consultation - converted to patient.", patientIds[0], at(-40, 10, 15)],
    ["Sameer Deshpande", "9877123456", "sameer.d@example.com", "Social", "new", "General health checkup enquiry.", null, hoursAgo(5)],
  ];
  const leadIds: number[] = [];
  leadRows.forEach((l) => {
    const res = insertLead.run(l[0], l[1], l[2], l[3], l[4], l[5], l[6], l[7], l[7]);
    leadIds.push(Number(res.lastInsertRowid));
  });
  // Link patient Meera back to her converted lead (id 11 by seed order).
  db.prepare("UPDATE patients SET source_lead_id = ? WHERE id = ?").run(leadIds[10], patientIds[0]);

  const insertFollowUp = db.prepare(
    `INSERT INTO follow_ups (title, notes, lead_id, patient_id, assigned_to, due_at, status, completed_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  type FollowUpSeed = [string, string | null, number | null, number | null, number, string, string, string | null, string];
  const followUpRows: FollowUpSeed[] = [
    ["Review HbA1c report", "Check fasting sugar trend before changing dosage.", null, patientIds[0], 1, at(-2, 11, 0), "pending", null, at(-4, 9, 0)],
    ["Confirm appointment slot", "Lead asked for an evening slot.", leadIds[0], null, 3, at(-1, 15, 0), "pending", null, at(-3, 9, 0)],
    ["BP check and medication review", null, null, patientIds[1], 2, at(0, 10, 30), "pending", null, at(-2, 9, 0)],
    ["Second opinion call", "Share previous reports before the call.", leadIds[7], null, 1, at(0, 12, 0), "pending", null, at(-2, 10, 0)],
    ["Migraine diary review", "Bring two-week trigger diary.", null, patientIds[4], 1, at(0, 16, 0), "pending", null, at(-2, 11, 0)],
    ["Inhaler technique check", null, null, patientIds[2], 4, at(2, 11, 0), "pending", null, at(-1, 10, 0)],
    ["Physiotherapy progress review", null, null, patientIds[3], 2, at(3, 9, 30), "pending", null, at(-1, 11, 0)],
    ["Initial consultation", "First visit - 30 minute slot.", leadIds[4], null, 3, at(4, 15, 0), "pending", null, now],
    ["Thyroid recheck", "Repeat TSH test advised.", null, patientIds[6], 1, at(6, 10, 0), "pending", null, now],
    ["Annual checkup report walkthrough", null, null, patientIds[5], 2, at(8, 17, 0), "pending", null, now],
    ["Vitamin D test review", "Test results normal. Supplement continued.", null, patientIds[7], 1, at(-3, 12, 0), "done", at(-3, 12, 20), at(-6, 9, 0)],
    ["Follow-up outreach", "Lead chose another clinic.", leadIds[9], null, 3, at(-5, 11, 0), "cancelled", null, at(-7, 9, 0)],
  ];
  followUpRows.forEach((f) => {
    insertFollowUp.run(f[0], f[1], f[2], f[3], f[4], f[5], f[6], f[7], f[8]);
  });

  const insertTask = db.prepare(
    `INSERT INTO tasks (title, description, lead_id, patient_id, assigned_to, priority, status, due_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  type TaskSeed = [string, string | null, number | null, number | null, number, string, string, string, string];
  const taskRows: TaskSeed[] = [
    ["Collect lab reports", "HbA1c and lipid profile from the lab partner.", null, patientIds[0], 3, "high", "todo", at(-1, 17, 0), at(-3, 9, 0)],
    ["Call no-show leads", "Follow up with yesterday's missed appointments.", null, null, 3, "medium", "in_progress", at(0, 18, 0), at(-1, 9, 0)],
    ["Order BP monitor for clinic", "Replace the faulty digital monitor.", null, null, 4, "low", "todo", at(5, 12, 0), at(-2, 9, 0)],
    ["Insurance pre-auth for Yusuf Ali", "Submit physiotherapy pre-authorisation.", null, patientIds[3], 3, "high", "todo", at(1, 11, 0), at(-1, 10, 0)],
    ["Send appointment reminders", "SMS reminders for tomorrow's follow-ups.", null, null, 3, "medium", "todo", at(0, 17, 30), at(-1, 11, 0)],
    ["Update patient consent forms", "Add new data-sharing clause to intake forms.", null, null, 4, "medium", "in_progress", at(3, 14, 0), at(-3, 10, 0)],
    ["Verify pharmacy stock list", "Review monthly stock before Friday order.", null, null, 4, "low", "todo", at(7, 10, 0), at(-1, 12, 0)],
    ["Share diet chart with Meera", "Send diabetic diet plan over email.", null, patientIds[0], 1, "medium", "done", at(-1, 13, 0), at(-3, 11, 0)],
    ["Train front desk on new intake form", "Quick 20 minute walkthrough with Priya.", null, null, 1, "low", "done", at(-4, 16, 0), at(-6, 10, 0)],
  ];
  taskRows.forEach((t) => {
    const res = insertTask.run(t[0], t[1], t[2], t[3], t[4], t[5], t[6], t[7], t[8], t[8]);
    if (t[0] === "Share diet chart with Meera") {
      db.prepare("UPDATE tasks SET updated_at = ? WHERE id = ?").run(at(-1, 18, 0), Number(res.lastInsertRowid));
    }
  });

  const insertActivity = db.prepare(
    "INSERT INTO activity_log (entity_type, entity_id, action, meta, created_at) VALUES (?, ?, ?, ?, ?)"
  );
  insertActivity.run("follow_up", 11, "completed", JSON.stringify({ name: "Vitamin D test review" }), hoursAgo(2));
  insertActivity.run("lead", leadIds[11], "created", JSON.stringify({ name: "Sameer Deshpande" }), hoursAgo(5));
  insertActivity.run("patient", patientIds[6], "updated", JSON.stringify({ name: "Neha Kulkarni" }), hoursAgo(26));
  insertActivity.run("task", 8, "completed", JSON.stringify({ name: "Share diet chart with Meera" }), hoursAgo(30));
  insertActivity.run("lead", leadIds[10], "converted", JSON.stringify({ name: "Meera Iyer" }), hoursAgo(48));
  insertActivity.run("patient", patientIds[0], "created", JSON.stringify({ name: "Meera Iyer" }), hoursAgo(54));
}
