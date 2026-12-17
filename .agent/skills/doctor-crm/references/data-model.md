# Data Model & Seed Data

## SQLite Schema

```sql
CREATE TABLE IF NOT EXISTS staff (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Staff',      -- 'Doctor' | 'Front Desk' | 'Nurse' | 'Staff'
  email TEXT,
  phone TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  source TEXT NOT NULL DEFAULT 'Walk-in',  -- Walk-in | Website | Referral | Phone | Social | Camp
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new','contacted','qualified','converted','lost')),
  notes TEXT,
  converted_patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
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
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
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
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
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
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);

CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,   -- lead | patient | follow_up | task
  entity_id INTEGER NOT NULL,
  action TEXT NOT NULL,        -- created | updated | converted | completed | deleted | imported
  meta TEXT,                   -- JSON string, optional
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

Notes:
- Timestamps are ISO-8601 UTC strings; format for display in local time in the UI.
- Overdue = `due_at < now` AND status is `pending` (follow-ups) or `todo|in_progress` (tasks).
- Enable `PRAGMA foreign_keys = ON;` on every connection.

## API Shapes

Lead:
```json
{ "id": 1, "name": "Rohan Sharma", "phone": "9876543210", "email": "rohan@example.com",
  "source": "Website", "status": "new", "notes": "Knee pain consultation",
  "converted_patient_id": null, "created_at": "...", "updated_at": "..." }
```

Task (with joined labels for UI):
```json
{ "id": 3, "title": "Collect lab reports", "assigned_to": 2,
  "assignee_name": "Priya Nair", "patient_id": 4, "patient_name": "Meera Iyer",
  "priority": "high", "status": "todo", "due_at": "2026-12-18T10:00:00.000Z" }
```

Follow-up: same pattern with `lead_id`, `patient_id`, `lead_name`, `patient_name`,
`assignee_name`, `due_at`, `status`, and computed `is_overdue` boolean.

Dashboard:
```json
{ "data": {
  "leads_total": 24, "leads_new": 7, "patients_total": 18,
  "followups_today": 5, "followups_overdue": 2,
  "tasks_open": 9, "tasks_overdue": 3,
  "followups": [ /* today's + overdue, max 10 */ ],
  "tasks": [ /* open tasks, max 10 */ ],
  "recent_activity": [ /* last 10 */ ]
} }
```

## Seed Data (demo, deterministic)

- **Staff:** Dr. Anjali Deshmukh (Doctor), Dr. Vikram Rao (Doctor),
  Priya Nair (Front Desk), Suresh Patil (Nurse).
- **Leads (~12):** mixed statuses and sources, Indian names, 10-digit phones,
  e.g. Rohan Sharma, Sneha Kulkarni, Imran Sheikh, Kavya Reddy, Arjun Mehta,
  Divya Pillai, Manoj Gupta, Fatima Khan. Include 5 `new`, 3 `contacted`,
  2 `qualified`, 1 `lost`, 1 `converted` (linked to a patient).
- **Patients (~8):** Meera Iyer, Rahul Verma, Ananya Singh, Yusuf Ali,
  Pooja Joshi, Karthik Nair, Neha Kulkarni, Sanjay Patel. Include one linked
  to the converted lead.
- **Follow-ups (~10):** a mix of overdue (yesterday), today (2-3), and upcoming
  (next 7 days), linked to leads/patients and assigned to staff.
- **Tasks (~9):** mix of todo / in_progress / done, priorities, assignees,
  some linked to patients/leads, 2-3 overdue.
- Seed only when tables are empty, so restarts preserve user edits.
- Provide a `POST /api/demo/reset` (or npm script `db:reset`) to wipe and reseed.
