"use client";

import { useEffect, useState } from "react";
import { apiSend } from "@/lib/api";
import { BLOOD_GROUPS, DEPARTMENTS, type Patient, type Staff } from "@/lib/types";
import { Button, Field, Input, Modal, Select, Textarea } from "@/components/ui";
import { useToast } from "@/components/toast";

export function PatientFormModal({
  open,
  patient,
  staff,
  onClose,
  onSaved,
}: {
  open: boolean;
  patient: Patient | null;
  staff: Staff[];
  onClose: () => void;
  onSaved: (patient: Patient, isNew: boolean) => void | Promise<void>;
}) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [address, setAddress] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(patient?.name ?? "");
    setPhone(patient?.phone ?? "");
    setWhatsapp(patient?.whatsapp ?? "");
    setEmail(patient?.email ?? "");
    setDepartment(patient?.department ?? "");
    setDob(patient?.dob ?? "");
    setGender(patient?.gender ?? "");
    setBloodGroup(patient?.blood_group ?? "");
    setAddress(patient?.address ?? "");
    setDoctorId(patient?.primary_doctor_id ? String(patient.primary_doctor_id) : "");
    setNotes(patient?.medical_notes ?? "");
    setErrors({});
  }, [open, patient]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!name.trim()) nextErrors.name = "Enter the patient's name";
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
        dob: dob || null,
        gender: gender || null,
        blood_group: bloodGroup || null,
        address,
        primary_doctor_id: doctorId ? Number(doctorId) : null,
        medical_notes: notes,
      };
      const saved = patient
        ? await apiSend<Patient>(`/api/patients/${patient.id}`, "PATCH", payload)
        : await apiSend<Patient>("/api/patients", "POST", payload);
      await onSaved(saved, !patient);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save patient", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={patient ? "Edit patient" : "Add patient"}
      description={patient ? "Keep contact and medical details up to date." : "Create a new patient record for the clinic."}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="patient-form" loading={saving}>
            {patient ? "Save changes" : "Add patient"}
          </Button>
        </>
      }
    >
      <form id="patient-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Full name" required error={errors.name}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Meera Iyer" autoFocus />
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
        <Field label="Date of birth">
          <Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
        </Field>
        <Field label="Gender">
          <Select value={gender} onChange={(e) => setGender(e.target.value)}>
            <option value="">Not specified</option>
            <option value="Female">Female</option>
            <option value="Male">Male</option>
            <option value="Other">Other</option>
          </Select>
        </Field>
        <Field label="Blood group">
          <Select value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)}>
            <option value="">Unknown</option>
            {BLOOD_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Primary doctor">
          <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
            <option value="">Not assigned</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.role})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Address">
          <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Area, city" />
        </Field>
        <Field label="Medical notes" className="sm:col-span-2">
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Conditions, allergies, ongoing treatment..."
          />
        </Field>
      </form>
    </Modal>
  );
}
