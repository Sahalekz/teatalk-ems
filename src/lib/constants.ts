import { Cadence, GradeLabel, TaskItem, UserProfile, AutoEvalStats, DepartmentReport } from '../types';

export const TEATALK_USERS: UserProfile[] = [
  {
    id: 'user-director',
    email: 'director@teatalk.com',
    name: 'Director',
    role: 'director',
    title: 'Director / Admin',
    department: 'Executive Management',
    access_scope: 'Full dashboard, all reports, approvals, scoring, evaluations, meetings',
    avatar_initials: 'DR',
    accent_color: '#3D0603',
  },
  {
    id: 'user-jibin',
    email: 'jibin@teatalk.com',
    name: 'Jibin Mathew',
    role: 'head',
    title: 'GM & Central Kitchen Head',
    department: 'GM & Central Kitchen',
    access_scope: 'GM & Central Kitchen reports, own tasks (create & update), view team scores',
    avatar_initials: 'JM',
    accent_color: '#7A2E1D',
  },
  {
    id: 'user-farhan',
    email: 'farhan@teatalk.com',
    name: 'Farhan Siddique',
    role: 'head',
    title: 'HR & Total Outlet Operations Head',
    department: 'HR & Outlet Operations',
    access_scope: 'HR & Operations reports, own tasks (create & update), view team scores',
    avatar_initials: 'FS',
    accent_color: '#C47B0A',
  },
  {
    id: 'user-ajmal',
    email: 'ajmal@teatalk.com',
    name: 'Ajmal Rasheed',
    role: 'head',
    title: 'Purchase Manager',
    department: 'Purchase & Inventory',
    access_scope: 'Purchase & Inventory reports, own tasks (create & update), view team scores',
    avatar_initials: 'AR',
    accent_color: '#5C3A21',
  },
];

/** Validate attachment URLs to prevent XSS / unsafe protocols */
export function isSafeProofUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return (
    /^https?:\/\//i.test(trimmed) ||
    /^data:image\//i.test(trimmed) ||
    /^data:application\/pdf/i.test(trimmed)
  );
}

export const DEPARTMENT_HEADS = TEATALK_USERS.filter((u) => u.role === 'head');

export function getUserByEmail(email: string): UserProfile | undefined {
  return TEATALK_USERS.find((u) => u.email.toLowerCase() === email.toLowerCase());
}

/** Exact PDF §4 required report checklist per department head */
export const REPORT_TEMPLATES: Record<string, string[]> = {
  'jibin@teatalk.com': [
    'Outlet performance and operations',
    'Manager performance',
    'Central kitchen production',
    'Stock supply',
    'Wastage',
    'Product quality and hygiene',
  ],
  'farhan@teatalk.com': [
    'Staff attendance and HR',
    'Vacancies and recruitment',
    'Staff training and performance',
    'Outlet-wise sales vs target',
    'AOV and customer count',
    'Repeat orders and add-on sales',
    'Sales improvement plan',
  ],
  'ajmal@teatalk.com': [
    'Weekly and outlet-wise purchase',
    'Purchase vs sales percentage',
    'Stock and inventory',
    'Wastage and expiry',
    'Supplier payments',
    "Next week's purchase plan",
  ],
};

export const KPI_GUIDES: Record<string, string> = {
  'jibin@teatalk.com': 'Central kitchen yield, wastage % (<2.5%), on-time stock supply, hygiene audit score, manager SLA.',
  'farhan@teatalk.com': 'Outlet sales vs target, AOV & customer count, attendance %, vacancy closure, repeat/add-on orders.',
  'ajmal@teatalk.com': 'Purchase vs sales %, expiry & wastage control, stockout count, supplier payment timeliness.',
};

/** ISO week helper (e.g. '2026-W52') */
export function getISOWeekKey(date: Date): string {
  const temp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((temp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function formatPeriodLabel(cadence: Cadence, key: string): string {
  if (cadence === 'monthly') {
    const [y, m] = key.split('-').map(Number);
    if (!y || !m) return key;
    const d = new Date(y, m - 1, 1);
    return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }
  const match = key.match(/^(\d{4})-W(\d{2})$/);
  if (!match) return key;
  const year = Number(match[1]);
  const week = Number(match[2]);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const start = new Date(jan4);
  start.setUTCDate(jan4.getUTCDate() - jan4Day + 1 + (week - 1) * 7);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return `Week ${week} (${fmt(start)} – ${fmt(end)})`;
}

export function getAdjacentPeriodKey(cadence: Cadence, key: string, offset: number): string {
  if (cadence === 'monthly') {
    const [y, m] = key.split('-').map(Number);
    const d = new Date(y, m - 1 + offset, 1);
    return getMonthKey(d);
  }
  const match = key.match(/^(\d{4})-W(\d{2})$/);
  if (!match) return key;
  const year = Number(match[1]);
  const week = Number(match[2]);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const target = new Date(jan4);
  target.setUTCDate(jan4.getUTCDate() - jan4Day + 1 + (week - 1 + offset) * 7);
  return getISOWeekKey(new Date(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate()));
}

/** Today's reference string (YYYY-MM-DD) */
export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const parts = iso.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3) return iso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Determine effective display status: unfinished tasks past due date show as Overdue */
export function getEffectiveStatus(task: TaskItem, todayISO = getTodayISO()): TaskItem['status'] {
  if (task.status === 'Achieved') return 'Achieved';
  if (task.status === 'Submitted') return 'Submitted';
  if (task.due_date && task.due_date < todayISO) return 'Overdue';
  return task.status;
}

export function isTaskOverdue(task: TaskItem, todayISO = getTodayISO()): boolean {
  return task.status !== 'Achieved' && Boolean(task.due_date && task.due_date < todayISO);
}

/** Compute PDF §2 dashboard metrics */
export function computeTaskStats(tasks: TaskItem[], todayISO = getTodayISO()) {
  const total = tasks.length;
  const achieved = tasks.filter((t) => t.status === 'Achieved').length;
  const overdue = tasks.filter((t) => isTaskOverdue(t, todayISO) || t.status === 'Overdue').length;
  const pending = Math.max(0, total - achieved - overdue);
  const completionRate = total > 0 ? Math.round((achieved / total) * 100) : 0;
  return { total, achieved, pending, overdue, completionRate };
}

/** Exact PDF §6 grade bands */
export function getGradeFromScore(score: number): GradeLabel {
  if (score >= 90) return 'Excellent';
  if (score >= 80) return 'Very Good';
  if (score >= 70) return 'Good';
  if (score >= 60) return 'Needs Improvement';
  return 'Poor';
}

export function getGradeBadgeClasses(grade: GradeLabel): string {
  switch (grade) {
    case 'Excellent':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Very Good':
      return 'bg-teal-50 text-teal-800 border-teal-200';
    case 'Good':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Needs Improvement':
      return 'bg-orange-50 text-orange-800 border-orange-200';
    case 'Poor':
      return 'bg-rose-50 text-rose-800 border-rose-200';
  }
}

export function getStatusBadgeClasses(status: TaskItem['status']): string {
  switch (status) {
    case 'Achieved':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Submitted':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'In Progress':
      return 'bg-indigo-50 text-indigo-800 border-indigo-200';
    case 'Overdue':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    case 'Pending':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Not Started':
    default:
      return 'bg-stone-100 text-stone-700 border-stone-200';
  }
}

export function getPriorityBadgeClasses(priority: TaskItem['priority']): string {
  switch (priority) {
    case 'High':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'Medium':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Low':
      return 'bg-stone-100 text-stone-600 border-stone-200';
  }
}

export function computeAutoEvalStats(
  subjectEmail: string,
  cadence: Cadence,
  periodKey: string,
  allTasks: TaskItem[],
  allReports: DepartmentReport[]
): AutoEvalStats {
  const periodTasks = allTasks.filter(
    (t) =>
      t.owner_email.toLowerCase() === subjectEmail.toLowerCase() &&
      t.cadence === cadence &&
      t.period_key === periodKey
  );
  const stats = computeTaskStats(periodTasks);
  const reportsSubmitted = allReports.filter(
    (r) =>
      r.owner_email.toLowerCase() === subjectEmail.toLowerCase() &&
      r.cadence === cadence &&
      r.period_key === periodKey &&
      (r.status === 'Submitted' || r.status === 'Reviewed')
  ).length;
  const suggestedTaskScore =
    stats.total > 0 ? Number(((stats.achieved / stats.total) * 40).toFixed(1)) : 0;
  const expectedReports = cadence === 'monthly' ? 4 : 1;
  const suggestedReportScore = Math.min(
    15,
    Number(((Math.min(reportsSubmitted, expectedReports) / expectedReports) * 15).toFixed(1))
  );
  return {
    total_tasks: stats.total,
    achieved_tasks: stats.achieved,
    pending_tasks: stats.pending,
    overdue_tasks: stats.overdue,
    completion_rate: stats.completionRate,
    reports_submitted: reportsSubmitted,
    suggested_task_score: suggestedTaskScore,
    suggested_report_score: suggestedReportScore,
  };
}
