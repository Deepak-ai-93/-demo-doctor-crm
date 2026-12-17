import { createClient, type Client, type InStatement } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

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
  whatsapp TEXT,
  email TEXT,
  department TEXT,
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
  whatsapp TEXT,
  email TEXT,
  department TEXT,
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

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

const SEED_VERSION = "2";

const globalForDb = globalThis as unknown as {
  __crmClient?: Client;
  __crmReady?: Promise<void>;
};

function createDbClient(): Client {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (url) {
    return createClient({ url, authToken });
  }
  const dataDir = process.env.VERCEL
    ? "/tmp/doctor-crm-data"
    : path.join(process.cwd(), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const fileUrl = pathToFileURL(path.join(dataDir, "crm.sqlite")).href;
  return createClient({ url: fileUrl });
}

export function getClient(): Client {
  if (!globalForDb.__crmClient) {
    globalForDb.__crmClient = createDbClient();
  }
  return globalForDb.__crmClient;
}

export function ready(): Promise<void> {
  if (!globalForDb.__crmReady) {
    globalForDb.__crmReady = initialize().catch((error) => {
      globalForDb.__crmReady = undefined;
      throw error;
    });
  }
  return globalForDb.__crmReady;
}

async function ensureColumn(client: Client, table: string, column: string, definition: string) {
  const info = await client.execute(`PRAGMA table_info(${table})`);
  const exists = info.rows.some((row) => String(row.name) === column);
  if (!exists) {
    await client.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

async function initialize() {
  const client = getClient();
  await client.execute("PRAGMA foreign_keys = ON");
  await client.executeMultiple(SCHEMA);
  await ensureColumn(client, "leads", "whatsapp", "TEXT");
  await ensureColumn(client, "leads", "department", "TEXT");
  await ensureColumn(client, "patients", "whatsapp", "TEXT");
  await ensureColumn(client, "patients", "department", "TEXT");

  const versionResult = await client.execute(
    "SELECT value FROM app_meta WHERE key = 'seed_version'"
  );
  const currentVersion = String(versionResult.rows[0]?.value ?? "");
  if (currentVersion !== SEED_VERSION) {
    await clearAll(client);
    await seed(client);
  }
}

async function clearAll(client: Client) {
  await client.batch(
    [
      "DELETE FROM activity_log",
      "DELETE FROM tasks",
      "DELETE FROM follow_ups",
      "DELETE FROM patients",
      "DELETE FROM leads",
      "DELETE FROM staff",
      "DELETE FROM app_meta",
      "DELETE FROM sqlite_sequence",
    ],
    "write"
  );
}

export async function resetDemo() {
  await ready();
  const client = getClient();
  await clearAll(client);
  await seed(client);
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

async function seed(client: Client) {
  const now = new Date().toISOString();
  const statements: InStatement[] = [];

  const staffRows: Array<[number, string, string, string, string]> = [
    [1, "Dr. Anjali Deshmukh", "Doctor", "anjali@topcluescrm.in", "9820011001"],
    [2, "Dr. Vikram Rao", "Doctor", "vikram@topcluescrm.in", "9820011002"],
    [3, "Priya Nair", "Front Desk", "priya@topcluescrm.in", "9820011003"],
    [4, "Suresh Patil", "Nurse", "suresh@topcluescrm.in", "9820011004"],
    [5, "Dr. Rohan Kulkarni", "Dental Surgeon", "rohan@topcluescrm.in", "9820011005"],
    [6, "Dr. Sneha Bhatt", "Physiotherapist", "sneha@topcluescrm.in", "9820011006"],
  ];
  for (const s of staffRows) {
    statements.push({
      sql: "INSERT INTO staff (id, name, role, email, phone, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      args: [s[0], s[1], s[2], s[3], s[4], now],
    });
  }

  const patientRows: Array<
    [number, string, string, string, string, string, string, string, string, string, number, string, number]
  > = [
    [1, "Meera Iyer", "9820011223", "9820011223", "meera.iyer@example.com", "General Medicine", "1988-04-12", "Female", "12 Rose Villa, Bandra West, Mumbai", "B+", 1, "Type 2 diabetes, on metformin. Quarterly HbA1c review.", -40],
    [2, "Rahul Verma", "9833442211", "9833442211", "rahul.verma@example.com", "Cardiology", "1979-09-03", "Male", "44 Lake View, Powai, Mumbai", "O+", 2, "Hypertension, BP monitoring twice a week.", -55],
    [3, "Ananya Singh", "9845567788", "9845567788", "ananya.singh@example.com", "General Medicine", "1995-12-21", "Female", "7 Palm Grove, Andheri East, Mumbai", "A+", 1, "Seasonal asthma. Inhaler prescribed.", -48],
    [4, "Yusuf Ali", "9867712340", "9867712340", "yusuf.ali@example.com", "Orthopaedics", "1969-06-18", "Male", "22 Marine Drive, Mumbai", "B+", 2, "Post-op knee replacement physiotherapy.", -35],
    [5, "Pooja Joshi", "9820099887", "9820099887", "pooja.joshi@example.com", "General Medicine", "1992-02-08", "Female", "501 Silver Heights, Thane", "O-", 1, "Migraine follow-up, maintaining trigger diary.", -30],
    [6, "Karthik Nair", "9876654321", "9876654321", "karthik.nair@example.com", "General Medicine", "1984-11-30", "Male", "18 Green Park, Navi Mumbai", "A+", 2, "Annual health checkup.", -22],
    [7, "Neha Kulkarni", "9812345678", "9812345678", "neha.kulkarni@example.com", "General Medicine", "1999-07-14", "Female", "9 Shivaji Nagar, Pune", "AB+", 1, "Thyroid profile borderline. Recheck in 6 weeks.", -14],
    [8, "Sanjay Patel", "9899887766", "9899887766", "sanjay.patel@example.com", "General Medicine", "1974-03-27", "Male", "33 Ashok Vihar, Nashik", "O+", 2, "Vitamin D deficiency.", -9],
    [9, "Aarav Kapoor", "9811122233", "9811122233", "aarav.kapoor@example.com", "Dental", "1996-08-19", "Male", "21 Hill Road, Bandra West, Mumbai", "A+", 5, "Dental cleaning done. Fissure sealant review in 6 months.", -6],
    [10, "Isha Malhotra", "9822233344", "9822233344", "isha.malhotra@example.com", "Dermatology", "1994-05-02", "Female", "8 Palm Springs, Malad West, Mumbai", "B+", 1, "Recurring acne, started topical treatment.", -3],
    [11, "Riya Sharma", "9833001101", "9833001101", "riya.sharma@example.com", "Pediatrics", "2021-06-11", "Female", "2 Sea Breeze, Versova, Mumbai", "A+", 1, "Recurrent ear infection, follow-up in 10 days.", -4],
    [12, "Mohan Rao", "9844002202", "9844002202", "mohan.rao@example.com", "ENT", "1971-01-25", "Male", "31 Lake Road, Thane", "O+", 2, "Chronic sinusitis, saline rinse advised.", -11],
    [13, "Sana Qureshi", "9855003303", "9855003303", "sana.qureshi@example.com", "Gynaecology", "1993-10-08", "Female", "14 Palm Court, Kurla, Mumbai", "B+", 1, "Antenatal checkup, second trimester.", -17],
    [14, "Dev Patel", "9866004404", "9866004404", "dev.patel@example.com", "Physiotherapy", "1990-03-16", "Male", "6 Hill View, Chembur, Mumbai", "AB+", 6, "Lower back pain, physiotherapy three times a week.", -8],
  ];
  for (const p of patientRows) {
    const created = at(p[12], 10, 15);
    statements.push({
      sql: `INSERT INTO patients (id, name, phone, whatsapp, email, department, dob, gender, address, blood_group, primary_doctor_id, medical_notes, source_lead_id, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
      args: [p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8], p[9], p[10], p[11], created, created],
    });
  }

  type LeadSeed = [
    number,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    number | null,
    string,
  ];
  const leadRows: LeadSeed[] = [
    [1, "Rohan Sharma", "9876543210", "9876543210", "rohan.sharma@example.com", "Orthopaedics", "Website", "qualified", "Knee pain after morning run, wants appointment this week.", null, at(-1, 9, 30)],
    [2, "Sneha Kulkarni", "9812345670", "9812345670", "sneha.k@example.com", "Dental", "Meta Lead Ads", "new", "Meta lead form: dental cleaning and whitening enquiry.", null, at(-1, 11, 10)],
    [3, "Imran Sheikh", "9922334455", "9922334455", "imran.sheikh@example.com", "General Medicine", "Google Ads", "new", "Searched for diabetes screening near Bandra.", null, at(-2, 14, 0)],
    [4, "Kavya Reddy", "9845098450", "9845098450", "kavya.reddy@example.com", "Dermatology", "Instagram", "contacted", "DM'd about acne and pigmentation consultation.", null, at(-3, 10, 20)],
    [5, "Arjun Mehta", "9833221100", "9833221100", "arjun.mehta@example.com", "Cardiology", "Walk-in", "new", "Walked in for BP check and ECG advice.", null, at(-4, 16, 5)],
    [6, "Divya Pillai", "9892012345", "9892012345", "divya.pillai@example.com", "Dermatology", "Meta Lead Ads", "contacted", "Meta lead form: skin allergy consult, prefers evening.", null, at(-5, 12, 45)],
    [7, "Manoj Gupta", "9867001122", "9867001122", "manoj.gupta@example.com", "General Medicine", "Camp", "new", "Health camp at Tech Park - full body checkup.", null, at(-6, 11, 30)],
    [8, "Fatima Khan", "9820887766", "9820887766", "fatima.khan@example.com", "Gynaecology", "Referral", "qualified", "Referred by Dr. Rane for second opinion.", null, at(-8, 15, 0)],
    [9, "Deepak Joshi", "9811223344", "9811223344", "deepak.joshi@example.com", "Physiotherapy", "WhatsApp", "contacted", "Asked about physiotherapy slots for lower back pain.", null, at(-10, 13, 15)],
    [10, "Ritu Agarwal", "9855667788", "9855667788", "ritu.agarwal@example.com", "Dental", "Meta Lead Ads", "lost", "Meta ad enquiry; chose another clinic closer to home.", null, at(-18, 10, 0)],
    [11, "Meera Iyer", "9820011223", "9820011223", "meera.iyer@example.com", "General Medicine", "Website", "converted", "Diabetes consultation - converted to patient.", 1, at(-40, 10, 15)],
    [12, "Sameer Deshpande", "9877123456", "9877123456", "sameer.d@example.com", "Orthopaedics", "Meta Lead Ads", "new", "Meta lead form: shoulder pain after gym, callback requested.", null, hoursAgo(5)],
    [13, "Ananya Verma", "9834567890", "9834567890", "ananya.verma@example.com", "Pediatrics", "Meta Lead Ads", "new", "Meta ad: child vaccination schedule enquiry.", null, hoursAgo(9)],
    [14, "Kabir Malhotra", "9812340987", "9812340987", "kabir.malhotra@example.com", "Dental", "Meta Lead Ads", "qualified", "Requested dental implant pricing and alignment consult.", null, hoursAgo(20)],
    [15, "Naina Kapoor", "9845612378", "9845612378", "naina.kapoor@example.com", "ENT", "Google Ads", "new", "Recurring sinusitis and ear blockage.", null, at(-2, 17, 30)],
    [16, "Vihaan Desai", "9867890123", "9867890123", "vihaan.desai@example.com", "Orthopaedics", "WhatsApp", "contacted", "WhatsApp enquiry: sports injury, ankle sprain.", null, at(-4, 12, 10)],
    [17, "Zoya Ansari", "9823456781", "9823456781", "zoya.ansari@example.com", "Dermatology", "Instagram", "new", "Instagram DM: hair fall treatment options.", null, at(-1, 18, 45)],
    [18, "Pranav Nair", "9856789012", "9856789012", "pranav.nair@example.com", "Cardiology", "Website", "contacted", "Family history of heart disease, wants preventive checkup.", null, at(-7, 10, 5)],
    [19, "Rahul Verma", "9833442211", "9833442211", "rahul.verma@example.com", "Cardiology", "Website", "converted", "Cardiology consultation - converted to patient.", 2, at(-57, 11, 0)],
    [20, "Ananya Singh", "9845567788", "9845567788", "ananya.singh@example.com", "General Medicine", "Meta Lead Ads", "converted", "Meta lead form: asthma consult - converted to patient.", 3, at(-50, 10, 0)],
    [21, "Yusuf Ali", "9867712340", "9867712340", "yusuf.ali@example.com", "Orthopaedics", "Referral", "converted", "Referred for knee replacement rehab - converted to patient.", 4, at(-37, 9, 0)],
    [22, "Pooja Joshi", "9820099887", "9820099887", "pooja.joshi@example.com", "General Medicine", "Google Ads", "converted", "Migraine consultation - converted to patient.", 5, at(-32, 14, 0)],
    [23, "Karthik Nair", "9876654321", "9876654321", "karthik.nair@example.com", "General Medicine", "Walk-in", "converted", "Walked in for annual checkup - converted to patient.", 6, at(-24, 11, 0)],
    [24, "Neha Kulkarni", "9812345678", "9812345678", "neha.kulkarni@example.com", "General Medicine", "Meta Lead Ads", "converted", "Meta lead form: thyroid check - converted to patient.", 7, at(-16, 12, 0)],
    [25, "Sanjay Patel", "9899887766", "9899887766", "sanjay.patel@example.com", "General Medicine", "WhatsApp", "converted", "WhatsApp enquiry: vitamin D test - converted to patient.", 8, at(-11, 15, 0)],
    [26, "Aarav Kapoor", "9811122233", "9811122233", "aarav.kapoor@example.com", "Dental", "Meta Lead Ads", "converted", "Meta lead form: dental cleaning - converted to patient.", 9, at(-8, 10, 0)],
    [27, "Isha Malhotra", "9822233344", "9822233344", "isha.malhotra@example.com", "Dermatology", "Instagram", "converted", "Instagram DM: acne consult - converted to patient.", 10, at(-5, 13, 0)],
    [28, "Riya Sharma", "9833001101", "9833001101", "riya.sharma@example.com", "Pediatrics", "Meta Lead Ads", "converted", "Meta lead form: child ear infection - converted to patient.", 11, at(-6, 16, 0)],
    [29, "Mohan Rao", "9844002202", "9844002202", "mohan.rao@example.com", "ENT", "Google Ads", "converted", "Google Ads: sinusitis consult - converted to patient.", 12, at(-13, 12, 0)],
    [30, "Sana Qureshi", "9855003303", "9855003303", "sana.qureshi@example.com", "Gynaecology", "Referral", "converted", "Referred for antenatal care - converted to patient.", 13, at(-19, 14, 0)],
    [31, "Dev Patel", "9866004404", "9866004404", "dev.patel@example.com", "Physiotherapy", "Website", "converted", "Website form: lower back pain - converted to patient.", 14, at(-10, 17, 0)],
    [32, "Aryan Kulkarni", "9876501234", "9876501234", "aryan.k@example.com", "Orthopaedics", "Instagram", "lost", "Wanted a weekend slot, not available.", null, at(-12, 11, 20)],
    [33, "Tanvi Shah", "9820456789", "9820456789", "tanvi.shah@example.com", "Dental", "Meta Lead Ads", "qualified", "Meta lead form: braces consultation.", null, at(-12, 15, 40)],
    [34, "Harsh Vardhan", "9988776655", "9988776655", "harsh.v@example.com", "Cardiology", "Camp", "new", "Camp ECG screening follow-up.", null, at(-15, 10, 10)],
    [35, "Ritika Sen", "9833224455", "9833224455", "ritika.sen@example.com", "Dermatology", "Meta Lead Ads", "lost", "Skin whitening enquiry, price sensitive.", null, at(-19, 13, 5)],
    [36, "Om Prakash", "9811224455", "9811224455", "om.prakash@example.com", "General Medicine", "Google Ads", "contacted", "Annual diabetes checkup.", null, at(-23, 9, 50)],
    [37, "Ayesha Siddiqui", "9845098321", "9845098321", "ayesha.s@example.com", "Pediatrics", "Instagram", "qualified", "Vaccination schedule for a two-year-old.", null, at(-26, 16, 20)],
    [38, "Nikhil Jain", "9899881122", "9899881122", "nikhil.jain@example.com", "ENT", "Website", "new", "Hearing test enquiry.", null, at(-29, 11, 45)],
    [39, "Swati Deshmukh", "9867554433", "9867554433", "swati.d@example.com", "Gynaecology", "WhatsApp", "contacted", "PCOD consultation.", null, at(-33, 14, 15)],
    [40, "Rajesh Khanna", "9822334455", "9822334455", "rajesh.khanna@example.com", "Orthopaedics", "Walk-in", "new", "Back pain after lifting.", null, at(-37, 12, 30)],
    [41, "Priyanka Tiwari", "9877001122", "9877001122", "priyanka.t@example.com", "Dermatology", "Google Ads", "new", "Hair fall treatment.", null, at(-41, 18, 5)],
    [42, "Aditya Rane", "9855112233", "9855112233", "aditya.rane@example.com", "Dental", "Camp", "lost", "Camp screening - did not respond to calls.", null, at(-45, 10, 40)],
    [43, "Lakshmi Menon", "9845009977", "9845009977", "lakshmi.menon@example.com", "General Medicine", "Referral", "new", "Referred by a neighbour for a thyroid check.", null, at(-49, 15, 25)],
    [44, "Farhan Shaikh", "9820556677", "9820556677", "farhan.shaikh@example.com", "Cardiology", "WhatsApp", "contacted", "Chest tightness on exertion.", null, at(-52, 9, 35)],
    [45, "Ishita Bose", "9833887766", "9833887766", "ishita.bose@example.com", "Physiotherapy", "Website", "new", "Posture correction for a desk job.", null, at(-58, 17, 10)],
  ];
  for (const l of leadRows) {
    statements.push({
      sql: `INSERT INTO leads (id, name, phone, whatsapp, email, department, source, status, notes, converted_patient_id, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [l[0], l[1], l[2], l[3], l[4], l[5], l[6], l[7], l[8], l[9], l[10], l[10]],
    });
  }

  const patientSourceLeads: Array<[number, number]> = [
    [1, 11], [2, 19], [3, 20], [4, 21], [5, 22], [6, 23], [7, 24],
    [8, 25], [9, 26], [10, 27], [11, 28], [12, 29], [13, 30], [14, 31],
  ];
  for (const [patientId, leadId] of patientSourceLeads) {
    statements.push({
      sql: "UPDATE patients SET source_lead_id = ? WHERE id = ?",
      args: [leadId, patientId],
    });
  }

  type FollowUpSeed = [
    number,
    string,
    string | null,
    number | null,
    number | null,
    number,
    string,
    string,
    string | null,
    string,
  ];
  const followUpRows: FollowUpSeed[] = [
    [1, "Review HbA1c report", "Check fasting sugar trend before changing dosage.", null, 1, 1, at(-2, 11, 0), "pending", null, at(-4, 9, 0)],
    [2, "Confirm appointment slot", "Lead asked for an evening slot.", 1, null, 3, at(-1, 15, 0), "pending", null, at(-3, 9, 0)],
    [3, "BP check and medication review", null, null, 2, 2, at(0, 10, 30), "pending", null, at(-2, 9, 0)],
    [4, "Second opinion call", "Share previous reports before the call.", 8, null, 1, at(0, 12, 0), "pending", null, at(-2, 10, 0)],
    [5, "Migraine diary review", "Bring two-week trigger diary.", null, 5, 1, at(0, 16, 0), "pending", null, at(-2, 11, 0)],
    [6, "Inhaler technique check", null, null, 3, 4, at(2, 11, 0), "pending", null, at(-1, 10, 0)],
    [7, "Physiotherapy progress review", null, null, 4, 6, at(3, 9, 30), "pending", null, at(-1, 11, 0)],
    [8, "Initial consultation", "First visit - 30 minute slot.", 5, null, 3, at(4, 15, 0), "pending", null, now],
    [9, "Thyroid recheck", "Repeat TSH test advised.", null, 7, 1, at(6, 10, 0), "pending", null, now],
    [10, "Annual checkup report walkthrough", null, null, 6, 2, at(8, 17, 0), "pending", null, now],
    [11, "Vitamin D test review", "Test results normal. Supplement continued.", null, 8, 1, at(-3, 12, 0), "done", at(-3, 12, 20), at(-6, 9, 0)],
    [12, "Follow-up outreach", "Lead chose another clinic.", 10, null, 3, at(-5, 11, 0), "cancelled", null, at(-7, 9, 0)],
    [13, "Dental cleaning consultation", "Meta lead form enquiry - confirm cleaning vs whitening.", 2, null, 5, at(0, 14, 30), "pending", null, at(-1, 11, 15)],
    [14, "Ortho callback - shoulder pain", "Meta lead form asked for a callback after 6 pm.", 12, null, 2, at(1, 11, 30), "pending", null, now],
    [15, "Implant pricing follow-up", "Share dental implant price range and book consult.", 14, null, 5, at(2, 16, 0), "pending", null, hoursAgo(20)],
    [16, "Share ECG report with cardiologist", null, null, 2, 2, at(-50, 11, 0), "done", at(-50, 12, 10), at(-52, 9, 0)],
    [17, "Follow up on ortho X-ray", null, null, 4, 2, at(-31, 10, 0), "done", at(-31, 11, 0), at(-33, 10, 0)],
    [18, "Migraine trigger check", null, null, 5, 1, at(-24, 16, 0), "done", at(-24, 16, 30), at(-26, 11, 0)],
    [19, "Share annual checkup summary", null, null, 6, 2, at(-18, 12, 0), "done", at(-18, 12, 40), at(-20, 10, 0)],
    [20, "Confirm vaccination slot", null, 37, null, 3, at(-22, 10, 0), "done", at(-22, 10, 20), at(-24, 9, 0)],
    [21, "Dental cleaning reminder", null, 26, null, 5, at(-6, 10, 0), "done", at(-6, 10, 15), at(-7, 10, 0)],
    [22, "Post-consultation feedback", null, null, 7, 3, at(-10, 16, 0), "done", at(-10, 17, 10), at(-12, 10, 0)],
    [23, "Vitamin D supplement check", null, null, 8, 1, at(-5, 11, 0), "done", at(-5, 11, 45), at(-7, 9, 0)],
    [24, "Antenatal visit reminder", null, null, 13, 3, at(-12, 10, 0), "done", at(-12, 10, 30), at(-14, 9, 0)],
    [25, "Braces consultation slot", null, 33, null, 5, at(-9, 14, 0), "done", at(-9, 14, 25), at(-11, 10, 0)],
    [26, "Cardiology camp report", null, 34, null, 2, at(-13, 12, 0), "done", at(-13, 12, 15), at(-15, 11, 0)],
    [27, "PCOD diet plan shared", null, 39, null, 1, at(-28, 15, 0), "done", at(-28, 15, 35), at(-30, 9, 0)],
    [28, "Back pain exercise sheet", null, null, 14, 6, at(-4, 10, 0), "done", at(-4, 10, 50), at(-6, 9, 0)],
    [29, "Insurance pre-auth follow-up", null, null, 4, 3, at(-29, 11, 0), "done", at(-29, 12, 5), at(-31, 10, 0)],
  ];
  for (const f of followUpRows) {
    statements.push({
      sql: `INSERT INTO follow_ups (id, title, notes, lead_id, patient_id, assigned_to, due_at, status, completed_at, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [f[0], f[1], f[2], f[3], f[4], f[5], f[6], f[7], f[8], f[9]],
    });
  }

  type TaskSeed = [
    number,
    string,
    string | null,
    number | null,
    number | null,
    number,
    string,
    string,
    string,
    string,
  ];
  const taskRows: TaskSeed[] = [
    [1, "Collect lab reports", "HbA1c and lipid profile from the lab partner.", null, 1, 3, "high", "todo", at(-1, 17, 0), at(-3, 9, 0)],
    [2, "Call no-show leads", "Follow up with yesterday's missed appointments.", null, null, 3, "medium", "in_progress", at(0, 18, 0), at(-1, 9, 0)],
    [3, "Order BP monitor for clinic", "Replace the faulty digital monitor.", null, null, 4, "low", "todo", at(5, 12, 0), at(-2, 9, 0)],
    [4, "Insurance pre-auth for Yusuf Ali", "Submit physiotherapy pre-authorisation.", null, 4, 3, "high", "todo", at(1, 11, 0), at(-1, 10, 0)],
    [5, "Send appointment reminders", "SMS reminders for tomorrow's follow-ups.", null, null, 3, "medium", "todo", at(0, 17, 30), at(-1, 11, 0)],
    [6, "Update patient consent forms", "Add new data-sharing clause to intake forms.", null, null, 4, "medium", "in_progress", at(3, 14, 0), at(-3, 10, 0)],
    [7, "Verify pharmacy stock list", "Review monthly stock before Friday order.", null, null, 4, "low", "todo", at(7, 10, 0), at(-1, 12, 0)],
    [8, "Share diet chart with Meera", "Send diabetic diet plan over email.", null, 1, 1, "medium", "done", at(-1, 13, 0), at(-3, 11, 0)],
    [9, "Train front desk on new intake form", "Quick 20 minute walkthrough with Priya.", null, null, 1, "low", "done", at(-4, 16, 0), at(-6, 10, 0)],
    [10, "Confirm dental chair calibration", "Dental unit service check before implant consults.", null, null, 5, "medium", "todo", at(1, 10, 0), at(-1, 14, 0)],
    [11, "Share Meta lead ads report with team", "Weekly source-wise lead quality review.", null, null, 1, "medium", "todo", at(0, 19, 0), at(-1, 15, 0)],
    [12, "Send welcome message to new patients", null, null, null, 3, "low", "done", at(-1, 12, 0), at(-2, 10, 0)],
    [13, "Upload camp screening sheets", null, null, null, 3, "medium", "done", at(-11, 17, 0), at(-13, 9, 0)],
    [14, "Order dental implant brochures", null, null, null, 5, "low", "done", at(-8, 12, 0), at(-10, 9, 0)],
    [15, "Share weekly source report", null, null, null, 1, "medium", "done", at(-7, 19, 0), at(-9, 9, 0)],
    [16, "File insurance documents", null, null, 4, 3, "high", "done", at(-5, 15, 0), at(-7, 9, 0)],
  ];
  for (const t of taskRows) {
    statements.push({
      sql: `INSERT INTO tasks (id, title, description, lead_id, patient_id, assigned_to, priority, status, due_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [t[0], t[1], t[2], t[3], t[4], t[5], t[6], t[7], t[8], t[9], t[0] === 8 ? at(-1, 18, 0) : t[9]],
    });
  }

  const activityRows: Array<[number, string, number, string, string, string]> = [
    [1, "follow_up", 11, "completed", JSON.stringify({ name: "Vitamin D test review" }), hoursAgo(2)],
    [2, "lead", 12, "created", JSON.stringify({ name: "Sameer Deshpande" }), hoursAgo(5)],
    [3, "patient", 7, "updated", JSON.stringify({ name: "Neha Kulkarni" }), hoursAgo(26)],
    [4, "task", 8, "completed", JSON.stringify({ name: "Share diet chart with Meera" }), hoursAgo(30)],
    [5, "lead", 11, "converted", JSON.stringify({ name: "Meera Iyer" }), hoursAgo(48)],
    [6, "patient", 1, "created", JSON.stringify({ name: "Meera Iyer" }), hoursAgo(54)],
  ];
  for (const a of activityRows) {
    statements.push({
      sql: "INSERT INTO activity_log (id, entity_type, entity_id, action, meta, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      args: [a[0], a[1], a[2], a[3], a[4], a[5]],
    });
  }

  statements.push({
    sql: "INSERT INTO app_meta (key, value) VALUES ('seed_version', ?)",
    args: [SEED_VERSION],
  });

  await client.batch(statements, "write");
}
