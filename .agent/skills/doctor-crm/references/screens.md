# Screens & Flows

## App Shell

Routes:
- `/` -> Dashboard
- `/leads` -> Lead pipeline list + CSV upload
- `/patients` -> Patient directory
- `/patients/:id` -> Patient detail (or drawer from list)
- `/follow-ups` -> Follow-up planner
- `/tasks` -> Task board/list
- Staff management is optional (seeded staff in dropdowns is enough).

Sidebar order: Dashboard, Leads, Patients, Follow-ups, Tasks.
Topbar: current page title on left; search, "Add" primary button contextual
to the page, and a small doctor avatar "Dr. Anjali" on the right.

## 1. Dashboard (`/`)

- KPI row (4 cards): Total Leads (with "X new"), Total Patients,
  Follow-ups Today (with overdue count badge if >0), Open Tasks
  (with overdue count).
- Two-column section:
  - Left: **Today's Follow-ups** list (name, title, time, assignee, Mark Done
    action, overdue items highlighted at top).
  - Right: **Open Tasks** list (title, priority pill, assignee, due date,
    checkbox to complete).
- Bottom: **Recent Activity** timeline (last 10 actions, relative time)
  and optionally **Leads by Source** mini chart.
- Each KPI card links to its page.

## 2. Leads (`/leads`)

- Header actions: **Upload CSV** (secondary, opens import modal) and
  **Add Lead** (primary, opens modal form).
- Filter bar: search (name/phone/email), status tabs or select, source select.
- Status summary chips with counts (`All 12`, `New 5`, ...).
- Table columns: Name (avatar initials + name + source), Phone, Email,
  Status pill (inline select to change status), Created, Actions
  (View, Convert to Patient, Delete).
- **CSV Upload modal:** drag-and-drop or file picker, template download hint
  (`name,phone,email,source,status,notes`), preview of first rows, Import
  button, result summary (imported / skipped / errors).
- **Convert to Patient:** confirm dialog, then navigate to the new patient and
  show toast. Converted leads show a "Converted" pill and disable Convert.
- Lead detail drawer: info + notes editable, related follow-ups/tasks, quick
  add follow-up.
- Empty state: "No leads yet" + Upload CSV / Add Lead CTA.

## 3. Patients (`/patients`)

- Header: search + **Add Patient** primary button.
- Table: Name, Phone, Gender/Age, Primary Doctor, Last visit/created,
  Open follow-ups count, Actions (View, Edit, Delete).
- Patient detail drawer/page:
  - Header: name, phone, badges, edit button.
  - Overview tab: contact info, DOB/age, gender, address, blood group, doctor,
    medical notes (editable).
  - Follow-ups tab: list + quick add form (title, due date/time, assignee).
  - Tasks tab: list + quick add (title, priority, assignee, due date).
  - Activity tab: timeline for this patient.
- Add/Edit patient modal with inline validation.

## 4. Follow-ups (`/follow-ups`)

- Views: **List** grouped by Overdue / Today / Upcoming / Completed
  (or filter tabs). Optional calendar view if time allows (simple month grid
  with dots for days containing follow-ups).
- Filters: status, assignee, entity type (lead/patient).
- Quick add modal: title, link to lead or patient (searchable select),
  due date + time, assignee, notes.
- Row actions: Mark Done (green check), Reschedule (date picker), Cancel, Delete.
- Overdue rows: red left border + "Overdue" pill + relative time ("2 days late").
- Today/overdue counts shown in page header.

## 5. Tasks (`/tasks`)

- View toggle: **List** (default, grouped by status or filterable) and
  optional **Board** (3 columns: To do, In progress, Done).
- Header action: **Assign Task** primary button.
- Filters: status, priority, assignee, related patient/lead.
- Task card/row: checkbox or status dropdown, title, linked patient/lead chip,
  priority pill, assignee avatar/name, due date (red if overdue), delete.
- Create/Edit modal: title, description, link to patient/lead (optional),
  assignee, priority, status, due date.
- Changing status or assignee persists instantly with toast; done tasks move
  to a collapsible "Completed" section.

## Global Behaviors

- All mutations show a success toast; failures show an error toast with reason.
- Deletes require a confirm dialog mentioning the item name.
- Search inputs debounce ~250ms.
- Loading states use skeletons, not spinners, for page-level content.
- Refresh buttons optional; data updates on mutation automatically.
- Mobile: sidebar becomes hamburger drawer; tables become cards; modals become
  bottom sheets or full-width dialogs with scroll.
