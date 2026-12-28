import {
  AuditLog,
  DatabaseState,
  DepartmentReport,
  MeetingRecord,
  PerformanceEvaluation,
  TaskItem,
  UserProfile,
} from '../types';
import { getUserByEmail, isSafeProofUrl, TEATALK_USERS } from './constants';
import { createSeedData } from './seed';
import { DATABASE_MODE, supabase } from './supabase';

const STORAGE_KEY = 'teatalk_ems_db_v1';
const SESSION_KEY = 'teatalk_ems_session_v1';

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function isDirector(actor: UserProfile): boolean {
  const authoritative = getUserByEmail(actor.email);
  return authoritative?.role === 'director' && actor.role === 'director';
}

function sanitizeAttachment(url?: string | null, name?: string | null) {
  if (!url) return { url: null, name: name || null };
  if (!isSafeProofUrl(url)) {
    throw new Error('Invalid file attachment type. Please upload an image or PDF.');
  }
  return { url, name: name || null };
}

function loadLocalDB(): DatabaseState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DatabaseState;
      if (parsed && Array.isArray(parsed.tasks) && Array.isArray(parsed.meetings)) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupt storage
  }
  const seed = createSeedData();
  saveLocalDB(seed);
  return seed;
}

function saveLocalDB(state: DatabaseState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function loadLocalSession(): UserProfile | null {
  try {
    const email = localStorage.getItem(SESSION_KEY);
    if (!email) return null;
    // Always re-resolve authoritative profile so role tampering in storage fails closed
    return getUserByEmail(email) || null;
  } catch {
    return null;
  }
}

function saveLocalSession(user: UserProfile | null): void {
  if (user) {
    localStorage.setItem(SESSION_KEY, user.email.toLowerCase());
  } else {
    localStorage.removeItem(SESSION_KEY);
  }
}

export async function getCurrentUser(): Promise<UserProfile | null> {
  if (DATABASE_MODE === 'supabase' && supabase) {
    const { data } = await supabase.auth.getUser();
    if (!data.user?.email) return null;
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('email', data.user.email.toLowerCase())
      .single();
    if (profile) return profile as UserProfile;
    return getUserByEmail(data.user.email) || null;
  }
  return loadLocalSession();
}

export async function signInUser(
  email: string,
  password: string
): Promise<{ user?: UserProfile; error?: string }> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !password) {
    return { error: 'Please enter both email and password.' };
  }

  if (DATABASE_MODE === 'supabase' && supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalized,
      password,
    });
    if (error) return { error: 'Invalid email or password.' };
    const matched = data.user?.email ? getUserByEmail(data.user.email) : undefined;
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('email', normalized)
      .single();
    if (profile) return { user: profile as UserProfile };
    if (matched) return { user: matched };
    return { error: 'Access denied. Account is not provisioned.' };
  }

  const found = TEATALK_USERS.find((u) => u.email.toLowerCase() === normalized);
  if (!found || password !== 'password123') {
    return { error: 'Invalid email or password.' };
  }
  saveLocalSession(found);
  return { user: found };
}

export async function signOutUser(): Promise<void> {
  if (DATABASE_MODE === 'supabase' && supabase) {
    await supabase.auth.signOut();
  } else {
    saveLocalSession(null);
  }
}

const ALLOWED_MIME_PREFIXES = ['image/', 'application/pdf'];

export async function uploadProofFile(
  file: File,
  actor: UserProfile
): Promise<{ url: string; name: string }> {
  if (!ALLOWED_MIME_PREFIXES.some((prefix) => file.type.startsWith(prefix))) {
    throw new Error('Only image files and PDF documents are allowed.');
  }
  if (file.size > 1.5 * 1024 * 1024) {
    throw new Error('File exceeds the 1.5 MB limit. Please upload a smaller file.');
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');

  if (DATABASE_MODE === 'supabase' && supabase) {
    const { data: authData } = await supabase.auth.getUser();
    const folder = authData.user?.id || actor.id;
    const path = `${folder}/${Date.now()}_${safeName}`;
    const { error } = await supabase.storage
      .from('task-proofs')
      .upload(path, file, { upsert: false, contentType: file.type });
    if (error) throw new Error('Unable to upload file right now.');
    const { data: signed, error: signErr } = await supabase.storage
      .from('task-proofs')
      .createSignedUrl(path, 60 * 60 * 24 * 30);
    if (signErr || !signed?.signedUrl) {
      throw new Error('Unable to generate secure file link.');
    }
    return { url: signed.signedUrl, name: safeName };
  }

  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read file.'));
    reader.readAsDataURL(file);
  });
  return { url, name: safeName };
}

export async function fetchDatabaseState(): Promise<DatabaseState> {
  if (DATABASE_MODE === 'supabase' && supabase) {
    const [tasksRes, meetingsRes, reportsRes, evalsRes, logsRes] = await Promise.all([
      supabase.from('tasks').select('*').order('created_at', { ascending: false }),
      supabase.from('meetings').select('*').order('meeting_date', { ascending: false }),
      supabase.from('reports').select('*').order('submitted_at', { ascending: false }),
      supabase.from('evaluations').select('*').order('updated_at', { ascending: false }),
      supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(80),
    ]);
    return {
      tasks: (tasksRes.data || []) as TaskItem[],
      meetings: (meetingsRes.data || []) as MeetingRecord[],
      reports: (reportsRes.data || []) as DepartmentReport[],
      evaluations: (evalsRes.data || []) as PerformanceEvaluation[],
      audit_logs: (logsRes.data || []) as AuditLog[],
    };
  }
  return loadLocalDB();
}

export async function addAuditLog(
  actor: UserProfile,
  action: string,
  entity_type: string,
  details: string,
  entity_id?: string | null
): Promise<AuditLog> {
  const authoritative = getUserByEmail(actor.email) || actor;
  const entry: AuditLog = {
    id: uid('log'),
    actor_email: authoritative.email,
    actor_name: authoritative.name,
    action,
    entity_type,
    entity_id: entity_id || null,
    details,
    created_at: new Date().toISOString(),
  };
  if (DATABASE_MODE === 'supabase' && supabase) {
    await supabase.from('audit_logs').insert({
      actor_email: entry.actor_email,
      actor_name: entry.actor_name,
      action: entry.action,
      entity_type: entry.entity_type,
      entity_id: entry.entity_id,
      details: entry.details,
    });
  } else {
    const db = loadLocalDB();
    db.audit_logs = [entry, ...db.audit_logs].slice(0, 100);
    saveLocalDB(db);
  }
  return entry;
}

export async function upsertTask(
  task: Omit<TaskItem, 'id' | 'created_at' | 'updated_at'> & { id?: string },
  actor: UserProfile
): Promise<TaskItem> {
  const director = isDirector(actor);
  const actorEmail = actor.email.toLowerCase();
  const isNew = !task.id;
  const safeAttachment = sanitizeAttachment(task.proof_url, task.proof_name);

  if (isNew && task.status === 'Achieved') {
    throw new Error('Tasks must be Submitted before they can be approved as Achieved.');
  }

  if (!director) {
    if (task.status === 'Achieved') {
      throw new Error('Only the Director can approve and mark a task as Achieved.');
    }
    if (isNew) {
      if (task.owner_email.toLowerCase() !== actorEmail) {
        throw new Error('You can only create tasks assigned to yourself.');
      }
      task = {
        ...task,
        owner_email: actor.email,
        created_by: actor.email,
        reviewer_comment: '',
        approved_by: null,
        approved_at: null,
        carried_forward: false,
        meeting_id: null,
      };
    }
  }

  const now = new Date().toISOString();
  const full: TaskItem = {
    ...task,
    proof_url: safeAttachment.url,
    proof_name: safeAttachment.name,
    id: task.id || uid('task'),
    created_at: now,
    updated_at: now,
  };

  if (DATABASE_MODE === 'supabase' && supabase) {
    if (isNew) {
      const { id: _ignore, created_at: _c, updated_at: _u, ...insertPayload } = full;
      const { data, error } = await supabase.from('tasks').insert(insertPayload).select().single();
      if (error) throw new Error(error.message);
      await addAuditLog(actor, 'TASK_CREATED', 'task', `Created task "${full.title}"`, data.id);
      return data as TaskItem;
    } else {
      const { data: existing, error: fetchErr } = await supabase
        .from('tasks')
        .select('*')
        .eq('id', full.id)
        .single();
      if (fetchErr || !existing) throw new Error('Task not found.');
      const existingTask = existing as TaskItem;

      if (!director) {
        if (existingTask.owner_email.toLowerCase() !== actorEmail) {
          throw new Error('You can only update your own tasks.');
        }
        if (existingTask.status === 'Achieved') {
          throw new Error('Approved tasks are locked and cannot be modified.');
        }
        const isSelfCreated = existingTask.created_by.toLowerCase() === actorEmail;
        const safeUpdate = {
          ...(isSelfCreated
            ? {
                title: full.title,
                target: full.target,
                cadence: full.cadence,
                period_key: full.period_key,
                due_date: full.due_date,
                priority: full.priority,
              }
            : {}),
          status: full.status,
          remarks: full.remarks,
          proof_url: full.proof_url,
          proof_name: full.proof_name,
        };
        const { data, error } = await supabase
          .from('tasks')
          .update(safeUpdate)
          .eq('id', full.id)
          .select()
          .single();
        if (error) throw new Error(error.message);
        await addAuditLog(actor, 'TASK_UPDATED', 'task', `Updated task "${existingTask.title}" → ${full.status}`, full.id);
        return data as TaskItem;
      }

      if (full.status === 'Achieved' && existingTask.status !== 'Achieved' && existingTask.status !== 'Submitted') {
        throw new Error('Tasks must be in Submitted status before they can be approved.');
      }

      const { created_at: _c, ...updatePayload } = full;
      const { data, error } = await supabase
        .from('tasks')
        .update(updatePayload)
        .eq('id', full.id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      await addAuditLog(actor, 'TASK_UPDATED', 'task', `Updated task "${full.title}" → ${full.status}`, full.id);
      return data as TaskItem;
    }
  }

  const db = loadLocalDB();
  if (isNew) {
    db.tasks = [full, ...db.tasks];
  } else {
    const existingTask = db.tasks.find((t) => t.id === full.id);
    if (!existingTask) throw new Error('Task not found.');

    if (!director) {
      if (existingTask.owner_email.toLowerCase() !== actorEmail) {
        throw new Error('You can only update your own tasks.');
      }
      if (existingTask.status === 'Achieved') {
        throw new Error('Approved tasks are locked and cannot be modified.');
      }
      const isSelfCreated = existingTask.created_by.toLowerCase() === actorEmail;
      const merged: TaskItem = {
        ...existingTask,
        ...(isSelfCreated
          ? {
              title: full.title,
              target: full.target,
              cadence: full.cadence,
              period_key: full.period_key,
              due_date: full.due_date,
              priority: full.priority,
            }
          : {}),
        status: full.status,
        remarks: full.remarks,
        proof_url: full.proof_url,
        proof_name: full.proof_name,
        updated_at: now,
      };
      db.tasks = db.tasks.map((t) => (t.id === full.id ? merged : t));
      saveLocalDB(db);
      await addAuditLog(actor, 'TASK_UPDATED', 'task', `Updated "${merged.title}" (${merged.status})`, full.id);
      return merged;
    }

    if (full.status === 'Achieved' && existingTask.status !== 'Achieved' && existingTask.status !== 'Submitted') {
      throw new Error('Tasks must be in Submitted status before they can be approved.');
    }

    db.tasks = db.tasks.map((t) =>
      t.id === full.id ? { ...t, ...full, created_at: t.created_at } : t
    );
  }
  saveLocalDB(db);
  await addAuditLog(
    actor,
    full.status === 'Achieved' ? 'TASK_APPROVED' : isNew ? 'TASK_CREATED' : 'TASK_UPDATED',
    'task',
    `${isNew ? 'Created' : full.status === 'Achieved' ? 'Approved' : 'Updated'} "${full.title}" (${full.status})`,
    full.id
  );
  return full;
}

export async function deleteTask(task: TaskItem, actor: UserProfile): Promise<void> {
  const director = isDirector(actor);
  const actorEmail = actor.email.toLowerCase();

  if (!director) {
    if (task.created_by.toLowerCase() !== actorEmail) {
      throw new Error('Only the task creator or the Director can delete this task.');
    }
    if (task.status === 'Achieved') {
      throw new Error('Approved tasks cannot be deleted by department heads. Ask the Director.');
    }
  }

  if (DATABASE_MODE === 'supabase' && supabase) {
    const { data, error } = await supabase
      .from('tasks')
      .delete()
      .eq('id', task.id)
      .select('id');
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) {
      throw new Error('Unable to delete this task. You may not have permission.');
    }
  } else {
    const db = loadLocalDB();
    const existing = db.tasks.find((t) => t.id === task.id);
    if (!existing) throw new Error('Task not found.');
    if (!director) {
      if (existing.created_by.toLowerCase() !== actorEmail) {
        throw new Error('Only the task creator or the Director can delete this task.');
      }
      if (existing.status === 'Achieved') {
        throw new Error('Approved tasks cannot be deleted by department heads. Ask the Director.');
      }
    }
    db.tasks = db.tasks.filter((t) => t.id !== task.id);
    saveLocalDB(db);
  }
  await addAuditLog(actor, 'TASK_DELETED', 'task', `Permanently deleted task "${task.title}"`, task.id);
}

export async function upsertMeeting(
  meeting: Omit<MeetingRecord, 'id' | 'created_at' | 'updated_at'> & { id?: string },
  actor: UserProfile
): Promise<MeetingRecord> {
  if (!isDirector(actor)) {
    throw new Error('Only the Director can manage meeting records.');
  }
  const now = new Date().toISOString();
  const isNew = !meeting.id;
  const full: MeetingRecord = {
    ...meeting,
    id: meeting.id || uid('mtg'),
    created_at: now,
    updated_at: now,
  };

  if (DATABASE_MODE === 'supabase' && supabase) {
    if (isNew) {
      const { id: _i, created_at: _c, updated_at: _u, ...payload } = full;
      const { data, error } = await supabase.from('meetings').insert(payload).select().single();
      if (error) throw new Error(error.message);
      await addAuditLog(actor, 'MEETING_LOGGED', 'meeting', `Recorded meeting "${full.title}"`, data.id);
      return data as MeetingRecord;
    } else {
      const { created_at: _c, ...payload } = full;
      const { data, error } = await supabase
        .from('meetings')
        .update(payload)
        .eq('id', full.id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      await addAuditLog(actor, 'MEETING_UPDATED', 'meeting', `Updated meeting "${full.title}"`, full.id);
      return data as MeetingRecord;
    }
  }

  const db = loadLocalDB();
  if (isNew) {
    db.meetings = [full, ...db.meetings];
  } else {
    db.meetings = db.meetings.map((m) => (m.id === full.id ? { ...m, ...full, created_at: m.created_at } : m));
  }
  saveLocalDB(db);
  await addAuditLog(
    actor,
    isNew ? 'MEETING_LOGGED' : 'MEETING_UPDATED',
    'meeting',
    `${isNew ? 'Recorded' : 'Updated'} meeting "${full.title}"`,
    full.id
  );
  return full;
}

export async function deleteMeeting(meeting: MeetingRecord, actor: UserProfile): Promise<void> {
  if (!isDirector(actor)) {
    throw new Error('Only the Director can delete meetings.');
  }
  if (DATABASE_MODE === 'supabase' && supabase) {
    const { error } = await supabase.from('meetings').delete().eq('id', meeting.id);
    if (error) throw new Error(error.message);
  } else {
    const db = loadLocalDB();
    db.meetings = db.meetings.filter((m) => m.id !== meeting.id);
    saveLocalDB(db);
  }
  await addAuditLog(actor, 'MEETING_DELETED', 'meeting', `Deleted meeting "${meeting.title}"`, meeting.id);
}

export async function upsertReport(
  report: Omit<DepartmentReport, 'id' | 'submitted_at' | 'updated_at'> & { id?: string },
  actor: UserProfile
): Promise<DepartmentReport> {
  const director = isDirector(actor);
  const actorEmail = actor.email.toLowerCase();
  const isNew = !report.id;
  const safeAttachment = sanitizeAttachment(report.proof_url, report.proof_name);

  if (!director) {
    if (report.status === 'Reviewed') {
      throw new Error('Only the Director can mark a report as Reviewed.');
    }
    if (isNew && report.owner_email.toLowerCase() !== actorEmail) {
      throw new Error('You can only submit reports under your own account.');
    }
    if (isNew) {
      report = {
        ...report,
        owner_email: actor.email,
        department: actor.department,
        reviewer_comment: '',
      };
    }
  }

  const now = new Date().toISOString();
  const full: DepartmentReport = {
    ...report,
    proof_url: safeAttachment.url,
    proof_name: safeAttachment.name,
    id: report.id || uid('rep'),
    submitted_at: now,
    updated_at: now,
  };

  if (DATABASE_MODE === 'supabase' && supabase) {
    if (isNew) {
      const { id: _i, submitted_at: _s, updated_at: _u, ...payload } = full;
      const { data, error } = await supabase.from('reports').insert(payload).select().single();
      if (error) throw new Error(error.message);
      await addAuditLog(actor, 'REPORT_SUBMITTED', 'report', `Submitted "${full.title}"`, data.id);
      return data as DepartmentReport;
    } else {
      const { data: existing, error: fetchErr } = await supabase
        .from('reports')
        .select('*')
        .eq('id', full.id)
        .single();
      if (fetchErr || !existing) throw new Error('Report not found.');
      const existingRep = existing as DepartmentReport;

      if (!director) {
        if (existingRep.owner_email.toLowerCase() !== actorEmail) {
          throw new Error('You can only edit your own reports.');
        }
        if (existingRep.status === 'Reviewed') {
          throw new Error('Reviewed reports are locked and cannot be modified.');
        }
        const safeUpdate = {
          items: full.items,
          summary: full.summary,
          proof_url: full.proof_url,
          proof_name: full.proof_name,
          status: full.status,
        };
        const { data, error } = await supabase
          .from('reports')
          .update(safeUpdate)
          .eq('id', full.id)
          .select()
          .single();
        if (error) throw new Error(error.message);
        await addAuditLog(actor, 'REPORT_UPDATED', 'report', `Updated "${existingRep.title}"`, full.id);
        return data as DepartmentReport;
      }

      const { submitted_at: _s, ...payload } = full;
      const { data, error } = await supabase
        .from('reports')
        .update(payload)
        .eq('id', full.id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      await addAuditLog(actor, 'REPORT_UPDATED', 'report', `Updated "${full.title}" (${full.status})`, full.id);
      return data as DepartmentReport;
    }
  }

  const db = loadLocalDB();
  if (isNew) {
    db.reports = [full, ...db.reports];
  } else {
    const existingRep = db.reports.find((r) => r.id === full.id);
    if (!existingRep) throw new Error('Report not found.');
    if (!director) {
      if (existingRep.owner_email.toLowerCase() !== actorEmail) {
        throw new Error('You can only edit your own reports.');
      }
      if (existingRep.status === 'Reviewed') {
        throw new Error('Reviewed reports are locked and cannot be modified.');
      }
      const merged: DepartmentReport = {
        ...existingRep,
        items: full.items,
        summary: full.summary,
        proof_url: full.proof_url,
        proof_name: full.proof_name,
        status: full.status,
        updated_at: now,
      };
      db.reports = db.reports.map((r) => (r.id === full.id ? merged : r));
      saveLocalDB(db);
      await addAuditLog(actor, 'REPORT_UPDATED', 'report', `Updated "${merged.title}"`, full.id);
      return merged;
    }
    db.reports = db.reports.map((r) => (r.id === full.id ? { ...r, ...full, submitted_at: r.submitted_at } : r));
  }
  saveLocalDB(db);
  await addAuditLog(
    actor,
    isNew ? 'REPORT_SUBMITTED' : 'REPORT_UPDATED',
    'report',
    `${isNew ? 'Submitted' : 'Updated'} "${full.title}" (${full.status})`,
    full.id
  );
  return full;
}

export async function upsertEvaluation(
  ev: Omit<PerformanceEvaluation, 'id' | 'updated_at'> & { id?: string },
  actor: UserProfile
): Promise<PerformanceEvaluation> {
  if (!isDirector(actor)) {
    throw new Error('Only the Director can score or finalize performance evaluations.');
  }
  const now = new Date().toISOString();
  const full: PerformanceEvaluation = {
    ...ev,
    evaluator_email: actor.email,
    id: ev.id || uid('ev'),
    updated_at: now,
  };

  if (DATABASE_MODE === 'supabase' && supabase) {
    const { id: _i, updated_at: _u, ...payload } = full;
    const { data, error } = await supabase
      .from('evaluations')
      .upsert(payload, { onConflict: 'subject_email,cadence,period_key' })
      .select()
      .single();
    if (error) throw new Error(error.message);
    await addAuditLog(
      actor,
      'EVALUATION_SAVED',
      'evaluation',
      `Evaluated ${full.subject_email} (${full.cadence} ${full.period_key}): ${full.total_score}/100 (${full.grade})`,
      data.id
    );
    return data as PerformanceEvaluation;
  }

  const db = loadLocalDB();
  const existingIdx = db.evaluations.findIndex(
    (e) =>
      e.subject_email.toLowerCase() === full.subject_email.toLowerCase() &&
      e.cadence === full.cadence &&
      e.period_key === full.period_key
  );
  if (existingIdx >= 0) {
    const keepId = db.evaluations[existingIdx].id;
    db.evaluations[existingIdx] = { ...full, id: keepId };
  } else {
    db.evaluations = [full, ...db.evaluations];
  }
  saveLocalDB(db);
  await addAuditLog(
    actor,
    'EVALUATION_SAVED',
    'evaluation',
    `Evaluated ${full.subject_email} (${full.cadence} ${full.period_key}): ${full.total_score}/100 (${full.grade})`,
    full.id
  );
  return full;
}

export function exportTasksToCSV(tasks: TaskItem[]): void {
  const header = [
    'Title',
    'Owner',
    'Cadence',
    'Period',
    'Priority',
    'Status',
    'Assigned Date',
    'Due Date',
    'Carried Forward',
    'Target',
    'Remarks',
    'Reviewer Comment',
  ];
  // Neutralize CSV formula injection (=, +, -, @)
  const escape = (v: unknown) => {
    const str = String(v ?? '');
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const rows = tasks.map((t) =>
    [
      t.title,
      getUserByEmail(t.owner_email)?.name || t.owner_email,
      t.cadence,
      t.period_key,
      t.priority,
      t.status,
      t.assigned_date,
      t.due_date,
      t.carried_forward ? 'Yes' : 'No',
      t.target,
      t.remarks,
      t.reviewer_comment,
    ]
      .map(escape)
      .join(',')
  );
  const csv = [header.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `teatalk-tasks-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
