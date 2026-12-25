export type UserRole = 'director' | 'head';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  title: string;
  department: string;
  access_scope: string;
  avatar_initials: string;
  accent_color: string;
}

export type Cadence = 'weekly' | 'monthly';

export type TaskPriority = 'High' | 'Medium' | 'Low';

export type TaskStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Submitted'
  | 'Achieved'
  | 'Pending'
  | 'Overdue';

export interface TaskItem {
  id: string;
  title: string;
  target: string;
  owner_email: string;
  cadence: Cadence;
  period_key: string; // e.g. '2026-W52' or '2026-12'
  assigned_date: string; // YYYY-MM-DD
  due_date: string; // YYYY-MM-DD
  priority: TaskPriority;
  status: TaskStatus;
  remarks: string;
  proof_url?: string | null;
  proof_name?: string | null;
  reviewer_comment: string;
  approved_by?: string | null;
  approved_at?: string | null;
  meeting_id?: string | null;
  carried_forward: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface MeetingRecord {
  id: string;
  title: string;
  type: Cadence;
  meeting_date: string; // YYYY-MM-DD
  period_key: string;
  attendees: string[]; // emails
  agenda: string;
  discussion: string;
  decisions: string;
  next_review_date?: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ReportFieldItem {
  label: string;
  value: string;
  status: 'On Track' | 'Watch' | 'Issue';
  note: string;
}

export type ReportStatus = 'Draft' | 'Submitted' | 'Reviewed';

export interface DepartmentReport {
  id: string;
  owner_email: string;
  department: string;
  cadence: Cadence;
  period_key: string;
  title: string;
  items: ReportFieldItem[];
  summary: string;
  proof_url?: string | null;
  proof_name?: string | null;
  status: ReportStatus;
  reviewer_comment: string;
  submitted_at: string;
  updated_at: string;
}

export type GradeLabel =
  | 'Excellent'
  | 'Very Good'
  | 'Good'
  | 'Needs Improvement'
  | 'Poor';

export interface AutoEvalStats {
  total_tasks: number;
  achieved_tasks: number;
  pending_tasks: number;
  overdue_tasks: number;
  completion_rate: number; // 0-100
  reports_submitted: number;
  suggested_task_score: number; // out of 40
  suggested_report_score: number; // out of 15
}

export interface PerformanceEvaluation {
  id: string;
  subject_email: string;
  evaluator_email: string;
  meeting_id?: string | null;
  cadence: Cadence;
  period_key: string;
  task_score: number; // 0-40 (auto-calculated from approved tasks)
  kpi_score: number; // 0-30
  report_score: number; // 0-15
  followup_score: number; // 0-15
  total_score: number; // 0-100
  grade: GradeLabel;
  comments: string;
  corrective_actions: string;
  next_targets: string;
  auto_stats: AutoEvalStats;
  status: 'Draft' | 'Finalized';
  updated_at: string;
}

export interface AuditLog {
  id: string;
  actor_email: string;
  actor_name: string;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  details: string;
  created_at: string;
}

export interface DatabaseState {
  tasks: TaskItem[];
  meetings: MeetingRecord[];
  reports: DepartmentReport[];
  evaluations: PerformanceEvaluation[];
  audit_logs: AuditLog[];
}

export type NavTab =
  | 'dashboard'
  | 'tasks'
  | 'meetings'
  | 'evaluations'
  | 'reports'
  | 'settings';
