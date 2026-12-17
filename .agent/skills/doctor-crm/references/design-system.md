# Light Theme Design System

A clean, trustworthy medical CRM. Bright, calm, and legible. No dark mode,
no gradients overload, no neon.

## Color Tokens (Tailwind CSS variables / config)

| Token | Hex | Use |
| --- | --- | --- |
| `bg` | `#F6F8FB` | App background |
| `surface` | `#FFFFFF` | Cards, sidebar, modals |
| `surface-muted` | `#F1F5F9` | Hover rows, subtle panels |
| `border` | `#E2E8F0` | Card borders, table dividers |
| `text` | `#0F172A` | Primary text |
| `text-muted` | `#64748B` | Secondary text, labels |
| `primary` | `#0D9488` | Teal - primary buttons, active nav, links |
| `primary-hover` | `#0F766E` | Primary hover |
| `primary-soft` | `#CCFBF1` | Active nav bg, soft badges |
| `info` | `#2563EB` | Links / informational accents |
| `success` | `#16A34A` / bg `#DCFCE7` | Done, qualified, healthy |
| `warning` | `#D97706` / bg `#FEF3C7` | Pending, medium priority, due soon |
| `danger` | `#DC2626` / bg `#FEE2E2` | Overdue, lost, high priority, delete |
| `neutral` | `#64748B` / bg `#F1F5F9` | New, cancelled, low priority |

Light mode only. Contrast: body text on white >= 4.5:1.

## Typography

- Font: `Inter`, system-ui fallback.
- Page title: 24px / 700. Section title: 16px / 600.
- Body: 14px. Meta/labels: 12px, `text-muted`, uppercase tracking optional.
- Numbers in KPI cards: 28px / 700, tabular-nums.

## Layout

- App shell: fixed 240px left sidebar (`surface`, right border) + main area
  on `bg`. Topbar inside main: page title, global search, primary action button.
- Content max-width ~1280px, padding `24px` desktop / `16px` mobile.
- Grid gaps 16-24px. Cards: `rounded-xl border border-border bg-surface shadow-sm`.
- Sidebar nav items: icon + label, 40px height, rounded-lg, active state
  `bg-primary-soft text-primary font-medium`, hover `bg-surface-muted`.
- Sidebar brand: small teal medical cross/heart icon + "MediCare CRM" title.

## Core Components

- **Button:** primary = teal filled; secondary = white with border; ghost = text only;
  danger = red. Heights 36px (md) / 40px (lg), rounded-lg, `transition-colors`.
  Icon buttons always have tooltip/title.
- **StatusPill:** rounded-full, 12px, px-2.5 py-0.5, colored by semantic token.
  Lead: new=neutral, contacted=info, qualified=success, converted=success/teal,
  lost=danger. Follow-up: pending=warning, done=success, cancelled=neutral.
  Task: todo=neutral, in_progress=info, done=success. Priority: low=neutral,
  medium=warning, high=danger.
- **Card:** white, `rounded-xl`, border, `p-5`, optional header with title + action.
- **Table:** header row `surface-muted` / muted uppercase 12px, row hover
  `surface-muted`, 1px `border` dividers, actions on the right. On `<md`
  render stacked cards instead of horizontal scroll where practical.
- **Modal:** centered, max-w-lg, white, rounded-2xl, overlay `bg-slate-900/30`,
  backdrop blur optional. Escape + overlay click closes. Focus first input.
- **Drawer:** slide-over from right (480px) for patient/lead detail with
  tabs: Overview, Follow-ups, Tasks, Activity.
- **Toast:** bottom-right, white card with colored left border, auto-dismiss 3s.
- **Empty state:** centered icon in soft circle, short title, one-line helper,
  and CTA button.
- **Skeleton:** animated `bg-slate-200` rounded blocks matching final layout.
- **Form fields:** label 13px medium, input 40px, border, `rounded-lg`,
  focus ring `ring-2 ring-primary/30`, error text red 12px under field.

## Micro-interactions

- Hover/active states on all clickable elements; `transition` 150-200ms.
- Status changes update immediately (optimistic) + toast confirmation.
- Overdue items show a subtle red left accent / red due-date text.
- KPI cards have icon in a tinted rounded square, clickable to filtered pages.
- Page transitions: simple fade/slide 150ms. Avoid heavy animation libraries.
- Use `lucide-react` icons at 16-20px, stroke 2.

## Charts (optional, if time allows)

- Use `recharts` with the palette above: teal primary, slate gridlines,
  no heavy legends. E.g. leads-by-source donut or weekly follow-up bar.
