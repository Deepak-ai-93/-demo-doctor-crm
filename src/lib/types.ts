export type LeadStatus = "new" | "contacted" | "qualified" | "converted" | "lost";
export type LeadSource =
  | "Walk-in"
  | "Website"
  | "Referral"
  | "Phone"
  | "Social"
  | "Camp"
  | "Meta Lead Ads"
  | "Google Ads"
  | "WhatsApp"
  | "Instagram";
export type FollowUpStatus = "pending" | "done" | "cancelled";
export type TaskStatus = "todo" | "in_progress" | "done";
export type Priority = "low" | "medium" | "high";

export const LEAD_STATUSES: LeadStatus[] = ["new", "contacted", "qualified", "converted", "lost"];
export const LEAD_SOURCES: LeadSource[] = [
  "Walk-in",
  "Website",
  "Referral",
  "Phone",
  "Social",
  "Camp",
  "Meta Lead Ads",
  "Google Ads",
  "WhatsApp",
  "Instagram",
];

export const DEPARTMENTS = [
  "General Medicine",
  "Orthopaedics",
  "Dental",
  "Dermatology",
  "Pediatrics",
  "Cardiology",
  "Physiotherapy",
  "ENT",
  "Gynaecology",
] as const;
export const FOLLOW_UP_STATUSES: FollowUpStatus[] = ["pending", "done", "cancelled"];
export const TASK_STATUSES: TaskStatus[] = ["todo", "in_progress", "done"];
export const PRIORITIES: Priority[] = ["low", "medium", "high"];
export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  converted: "Converted",
  lost: "Lost",
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To do",
  in_progress: "In progress",
  done: "Done",
};

export interface Staff {
  id: number;
  name: string;
  role: string;
  email: string | null;
  phone: string | null;
  created_at: string;
}

export interface Lead {
  id: number;
  name: string;
  phone: string;
  whatsapp: string | null;
  email: string | null;
  department: string | null;
  source: string;
  status: LeadStatus;
  notes: string | null;
  converted_patient_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface Patient {
  id: number;
  name: string;
  phone: string;
  whatsapp: string | null;
  email: string | null;
  department: string | null;
  dob: string | null;
  gender: string | null;
  address: string | null;
  blood_group: string | null;
  primary_doctor_id: number | null;
  medical_notes: string | null;
  source_lead_id: number | null;
  created_at: string;
  updated_at: string;
  primary_doctor_name?: string | null;
  open_follow_ups?: number;
  open_tasks?: number;
}

export interface FollowUp {
  id: number;
  title: string;
  notes: string | null;
  lead_id: number | null;
  patient_id: number | null;
  assigned_to: number | null;
  due_at: string;
  status: FollowUpStatus;
  completed_at: string | null;
  created_at: string;
  lead_name?: string | null;
  patient_name?: string | null;
  assignee_name?: string | null;
  is_overdue?: boolean;
}

export interface Task {
  id: number;
  title: string;
  description: string | null;
  lead_id: number | null;
  patient_id: number | null;
  assigned_to: number | null;
  priority: Priority;
  status: TaskStatus;
  due_at: string | null;
  created_at: string;
  updated_at: string;
  lead_name?: string | null;
  patient_name?: string | null;
  assignee_name?: string | null;
  is_overdue?: boolean;
}

export interface ActivityItem {
  id: number;
  entity_type: "lead" | "patient" | "follow_up" | "task";
  entity_id: number;
  action: string;
  meta: Record<string, unknown> | null;
  subject?: string;
  created_at: string;
}

export interface DashboardData {
  leads_total: number;
  leads_new: number;
  patients_total: number;
  followups_today: number;
  followups_overdue: number;
  tasks_open: number;
  tasks_overdue: number;
  lead_pipeline: Record<LeadStatus, number>;
  followups: FollowUp[];
  tasks: Task[];
  recent_activity: ActivityItem[];
}

export interface PatientDetail {
  patient: Patient;
  follow_ups: FollowUp[];
  tasks: Task[];
  activity: ActivityItem[];
}

export interface ImportResult {
  imported: number;
  skipped: number;
  errors: string[];
}

export interface ReportsData {
  leads: Lead[];
  patients: Patient[];
  follow_ups: FollowUp[];
  tasks: Task[];
  staff: Staff[];
}
