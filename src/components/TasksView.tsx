import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Paperclip,
  Plus,
  Search,
  Trash2,
  Upload,
  AlertCircle,
} from 'lucide-react';
import {
  Cadence,
  MeetingRecord,
  TaskItem,
  TaskPriority,
  TaskStatus,
  UserProfile,
} from '../types';
import {
  DEPARTMENT_HEADS,
  formatPeriodLabel,
  formatShortDate,
  getEffectiveStatus,
  getISOWeekKey,
  getMonthKey,
  getPriorityBadgeClasses,
  getStatusBadgeClasses,
  getTodayISO,
  getUserByEmail,
  isSafeProofUrl,
} from '../lib/constants';
import { deleteTask, exportTasksToCSV, uploadProofFile, upsertTask } from '../lib/store';
import { Avatar, EmptyState, Modal, Pill } from './ui';

interface TasksViewProps {
  currentUser: UserProfile;
  cadence: Cadence;
  periodKey: string;
  tasks: TaskItem[];
  meetings: MeetingRecord[];
  onRefresh: () => Promise<void>;
  externalSelectedTask?: TaskItem | null;
  onClearExternalTask?: () => void;
  defaultMeetingId?: string | null;
  onClearDefaultMeeting?: () => void;
}

const HEAD_STATUS_OPTIONS: TaskStatus[] = ['Pending', 'Submitted'];
const DIRECTOR_STATUS_OPTIONS: TaskStatus[] = [
  'Pending',
  'Submitted',
  'Overdue',
  'Achieved',
];

export const TasksView: React.FC<TasksViewProps> = ({
  currentUser,
  cadence,
  periodKey,
  tasks,
  meetings,
  onRefresh,
  externalSelectedTask,
  onClearExternalTask,
  defaultMeetingId,
  onClearDefaultMeeting,
}) => {
  const isDirector = currentUser.role === 'director';

  const [scope, setScope] = useState<'period' | 'all' | 'carry'>('period');
  const [cadenceFilter, setCadenceFilter] = useState<'all' | Cadence>(cadence);
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');

  // Form fields
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');
  const [ownerEmail, setOwnerEmail] = useState(DEPARTMENT_HEADS[0].email);
  const [taskCadence, setTaskCadence] = useState<Cadence>(cadence);
  const [taskPeriodKey, setTaskPeriodKey] = useState(periodKey);
  const [assignedDate, setAssignedDate] = useState(getTodayISO());
  const [dueDate, setDueDate] = useState(getTodayISO());
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [status, setStatus] = useState<TaskStatus>('Pending');
  const [remarks, setRemarks] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [proofName, setProofName] = useState('');
  const [reviewerComment, setReviewerComment] = useState('');
  const [meetingId, setMeetingId] = useState<string>('');
  const [carriedForward, setCarriedForward] = useState(false);

  useEffect(() => {
    setCadenceFilter(cadence);
  }, [cadence]);

  useEffect(() => {
    if (externalSelectedTask) {
      openEditModal(externalSelectedTask);
      onClearExternalTask?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalSelectedTask]);

  useEffect(() => {
    if (defaultMeetingId) {
      openNewModal(defaultMeetingId);
      onClearDefaultMeeting?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultMeetingId]);

  const openNewModal = (linkMeetingId?: string) => {
    setEditingTask(null);
    setFormError('');
    setTitle('');
    setTarget('');
    setOwnerEmail(isDirector ? DEPARTMENT_HEADS[0].email : currentUser.email);
    const mtg = isDirector && linkMeetingId ? meetings.find((m) => m.id === linkMeetingId) : undefined;
    const c = mtg ? mtg.type : cadence;
    setTaskCadence(c);
    setTaskPeriodKey(mtg ? mtg.period_key : c === 'weekly' ? getISOWeekKey(new Date()) : getMonthKey(new Date()));
    setAssignedDate(getTodayISO());
    const due = new Date();
    due.setDate(due.getDate() + (c === 'weekly' ? 5 : 14));
    setDueDate(due.toISOString().slice(0, 10));
    setPriority('Medium');
    setStatus('Pending');
    setRemarks('');
    setProofUrl('');
    setProofName('');
    setReviewerComment('');
    setMeetingId(isDirector ? linkMeetingId || '' : '');
    setCarriedForward(false);
    setModalOpen(true);
  };

  const openEditModal = (t: TaskItem) => {
    setEditingTask(t);
    setFormError('');
    setTitle(t.title);
    setTarget(t.target);
    setOwnerEmail(t.owner_email);
    setTaskCadence(t.cadence);
    setTaskPeriodKey(t.period_key);
    setAssignedDate(t.assigned_date);
    setDueDate(t.due_date);
    setPriority(t.priority);
    setStatus(t.status);
    setRemarks(t.remarks || '');
    setProofUrl(t.proof_url || '');
    setProofName(t.proof_name || '');
    setReviewerComment(t.reviewer_comment || '');
    setMeetingId(t.meeting_id || '');
    setCarriedForward(t.carried_forward);
    setModalOpen(true);
  };

  const isOwnedByMe = editingTask
    ? editingTask.owner_email.toLowerCase() === currentUser.email.toLowerCase()
    : true;
  const isSelfCreatedTask = editingTask
    ? editingTask.created_by.toLowerCase() === currentUser.email.toLowerCase()
    : true;
  const isLockedApproved = Boolean(editingTask && editingTask.status === 'Achieved' && !isDirector);

  const canEditTask = editingTask
    ? isDirector || (isOwnedByMe && !isLockedApproved)
    : true;
  const canEditDefinition = editingTask
    ? isDirector || (isOwnedByMe && isSelfCreatedTask && !isLockedApproved)
    : true;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFormError('');
    try {
      const uploaded = await uploadProofFile(file, currentUser);
      setProofUrl(uploaded.url);
      setProofName(uploaded.name);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent, overrideStatus?: TaskStatus) => {
    e.preventDefault();
    if (!canEditTask) return;
    setSaving(true);
    setFormError('');
    const finalStatus = overrideStatus || status;
    try {
      if (finalStatus === 'Achieved' && !isDirector) {
        setFormError('Only the Director can approve a task as Achieved.');
        setSaving(false);
        return;
      }
      if (
        finalStatus === 'Achieved' &&
        (!editingTask || (editingTask.status !== 'Submitted' && editingTask.status !== 'Achieved'))
      ) {
        setFormError('Tasks must be in Submitted status before they can be approved.');
        setSaving(false);
        return;
      }
      const enforcedOwner = isDirector
        ? ownerEmail
        : editingTask
        ? editingTask.owner_email
        : currentUser.email;
      await upsertTask(
        {
          id: editingTask?.id,
          title: title.trim(),
          target: target.trim(),
          owner_email: enforcedOwner,
          cadence: taskCadence,
          period_key: taskPeriodKey,
          assigned_date: assignedDate,
          due_date: dueDate,
          priority,
          status: finalStatus,
          remarks: remarks.trim(),
          proof_url: proofUrl || null,
          proof_name: proofName || null,
          reviewer_comment: isDirector
            ? reviewerComment.trim()
            : editingTask?.reviewer_comment || '',
          approved_by:
            finalStatus === 'Achieved' ? currentUser.email : editingTask?.approved_by || null,
          approved_at:
            finalStatus === 'Achieved'
              ? getTodayISO()
              : editingTask?.approved_at || null,
          meeting_id: isDirector ? meetingId || null : editingTask?.meeting_id || null,
          carried_forward: isDirector ? carriedForward : editingTask?.carried_forward || false,
          created_by: editingTask?.created_by || currentUser.email,
        },
        currentUser
      );
      await onRefresh();
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save task');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickApprove = async (t: TaskItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isDirector || t.status !== 'Submitted') return;
    await upsertTask(
      {
        ...t,
        status: 'Achieved',
        approved_by: currentUser.email,
        approved_at: getTodayISO(),
        reviewer_comment: t.reviewer_comment || 'Approved by Director.',
      },
      currentUser
    );
    await onRefresh();
  };

  const handleDelete = async () => {
    if (!editingTask) return;
    const allowed =
      isDirector ||
      (editingTask.created_by.toLowerCase() === currentUser.email.toLowerCase() &&
        editingTask.status !== 'Achieved');
    if (!allowed) return;
    if (
      !confirm(
        `Permanently delete "${editingTask.title}"? It will be removed for everyone and excluded from all counts.`
      )
    ) {
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await deleteTask(editingTask, currentUser);
      await onRefresh();
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to delete task');
    } finally {
      setSaving(false);
    }
  };

  const filtered = tasks.filter((t) => {
    const eff = getEffectiveStatus(t);
    if (scope === 'period') {
      if (t.cadence !== cadence || t.period_key !== periodKey) return false;
    } else if (scope === 'carry') {
      if (t.status === 'Achieved') return false;
      if (eff !== 'Overdue' && !t.carried_forward) return false;
    }
    if (scope !== 'period' && cadenceFilter !== 'all' && t.cadence !== cadenceFilter) return false;
    if (ownerFilter !== 'all' && t.owner_email !== ownerFilter) return false;
    if (statusFilter !== 'all' && eff !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${t.title} ${t.target} ${t.remarks} ${getUserByEmail(t.owner_email)?.name || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const carryCount = tasks.filter(
    (t) => t.status !== 'Achieved' && (getEffectiveStatus(t) === 'Overdue' || t.carried_forward)
  ).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#24120F] tracking-tight">
            Tasks &amp; Action Tracker
          </h1>
          <p className="text-sm text-stone-500 mt-0.5">
            {isDirector
              ? 'Assign weekly/monthly tasks, review submitted proof, and approve to count as Achieved.'
              : 'Update your assigned tasks with proof, and view team progress transparently.'}
          </p>
        </div>

        <div className="flex items-center gap-2 no-print">
          <button
            onClick={() => exportTasksToCSV(filtered)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE2D8] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            onClick={() => openNewModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3D0603] hover:bg-[#2A0402] text-white text-xs font-semibold transition cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" /> {isDirector ? 'Assign Task' : 'Add My Task'}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-[#EAE2D8] p-3.5 shadow-2xs space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex p-0.5 rounded-xl bg-[#F5F2EB] border border-[#EAE2D8]">
            <button
              onClick={() => setScope('period')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                scope === 'period' ? 'bg-white text-[#3D0603] shadow-2xs' : 'text-stone-600'
              }`}
            >
              {formatPeriodLabel(cadence, periodKey)}
            </button>
            <button
              onClick={() => setScope('carry')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                scope === 'carry' ? 'bg-white text-rose-700 shadow-2xs' : 'text-stone-600'
              }`}
            >
              Action Tracker
              {carryCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                  {carryCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                scope === 'all' ? 'bg-white text-[#3D0603] shadow-2xs' : 'text-stone-600'
              }`}
            >
              All History
            </button>
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks or owners..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-[#EAE2D8] bg-[#FCF9F4] text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#3D0603]/20"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F3ECE2]">
          {scope !== 'period' && (
            <select
              value={cadenceFilter}
              onChange={(e) => setCadenceFilter(e.target.value as 'all' | Cadence)}
              className="px-2.5 py-1.5 rounded-lg border border-[#EAE2D8] bg-white text-xs text-stone-700 focus:outline-none"
            >
              <option value="all">All Cadences</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          )}
          <select
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-[#EAE2D8] bg-white text-xs text-stone-700 focus:outline-none"
          >
            <option value="all">All Team Members</option>
            {DEPARTMENT_HEADS.map((u) => (
              <option key={u.email} value={u.email}>
                {u.name} {u.email === currentUser.email ? '(Me)' : ''}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-[#EAE2D8] bg-white text-xs text-stone-700 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            {DIRECTOR_STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <span className="ml-auto text-[11px] text-stone-400">
            Showing {filtered.length} task{filtered.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {/* Task List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<AlertCircle className="w-5 h-5" />}
          title="No tasks match this filter"
          description="Try switching to All History, changing filters, or assign a new task."
          action={
            <button
              onClick={() => openNewModal()}
              className="px-3.5 py-2 rounded-xl bg-[#3D0603] text-white text-xs font-semibold cursor-pointer"
            >
              {isDirector ? 'Assign First Task' : 'Add My First Task'}
            </button>
          }
        />
      ) : (
        <div className="bg-white rounded-2xl border border-[#EAE2D8] shadow-2xs overflow-hidden print-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-[11px] uppercase tracking-wider text-stone-400 bg-[#FCF9F4] border-b border-[#EFE8DE]">
                  <th className="py-3 px-5 font-semibold">Task &amp; Target</th>
                  <th className="py-3 px-4 font-semibold">Owner</th>
                  <th className="py-3 px-3 font-semibold">Priority</th>
                  <th className="py-3 px-4 font-semibold">Due Date</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-5 font-semibold text-right no-print">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECE2]">
                {filtered.map((t) => {
                  const owner = getUserByEmail(t.owner_email);
                  const eff = getEffectiveStatus(t);
                  const isMine = t.owner_email.toLowerCase() === currentUser.email.toLowerCase();
                  return (
                    <tr
                      key={t.id}
                      onClick={() => openEditModal(t)}
                      className="hover:bg-[#FCF9F4] transition cursor-pointer"
                    >
                      <td className="py-3.5 px-5 max-w-md">
                        <div className="flex items-start gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-stone-900 leading-snug">{t.title}</p>
                            {t.target && (
                              <p className="text-xs text-stone-500 line-clamp-1 mt-0.5">
                                {t.target}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center gap-2 mt-1.5">
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 capitalize">
                                {t.cadence}
                              </span>
                              {t.carried_forward && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                  Carried Forward
                                </span>
                              )}
                              {t.proof_name && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-[#3D0603] font-medium">
                                  <Paperclip className="w-3 h-3" /> {t.proof_name}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Avatar user={owner} size="sm" />
                          <div>
                            <p className="text-xs font-medium text-stone-800">
                              {owner?.name || t.owner_email}
                            </p>
                            {isMine && (
                              <p className="text-[10px] text-[#3D0603] font-semibold">Assigned to you</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <Pill className={getPriorityBadgeClasses(t.priority)}>{t.priority}</Pill>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-stone-600 whitespace-nowrap">
                        {formatShortDate(t.due_date)}
                      </td>
                      <td className="py-3.5 px-4">
                        <Pill className={getStatusBadgeClasses(eff)}>{eff}</Pill>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap no-print">
                        {isDirector && t.status === 'Submitted' ? (
                          <button
                            onClick={(e) => handleQuickApprove(t, e)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold transition cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                          </button>
                        ) : (
                          <span className="text-xs font-medium text-stone-500">
                            {isMine || isDirector ? 'Update' : 'View'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Task Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingTask
            ? canEditTask
              ? 'Update Task & Proof'
              : 'View Task Details'
            : isDirector
            ? 'Assign New Task'
            : 'Add My Task'
        }
        subtitle={
          editingTask
            ? 'A task counts as Achieved only after the Director approves it.'
            : isDirector
            ? 'Create a weekly or monthly task with clear target and deadline.'
            : 'Tasks you add are assigned to your account and reviewed by the Director for approval.'
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          {isLockedApproved && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              This task has been approved by the Director and is locked from further edits.
            </div>
          )}
          {!isLockedApproved && !canEditTask && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
              View-only mode — this task is assigned to another department head.
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">Task Title *</label>
            <input
              required
              disabled={!canEditDefinition}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Weekly kitchen wastage report"
              className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm disabled:bg-stone-50 disabled:text-stone-600 focus:outline-none focus:ring-2 focus:ring-[#3D0603]/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Expected Result / Target
            </label>
            <textarea
              rows={2}
              disabled={!canEditDefinition}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="Clear measurable outcome expected..."
              className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm disabled:bg-stone-50 disabled:text-stone-600 focus:outline-none focus:ring-2 focus:ring-[#3D0603]/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Assigned Owner
              </label>
              <select
                disabled={!isDirector}
                value={isDirector ? ownerEmail : editingTask ? editingTask.owner_email : currentUser.email}
                onChange={(e) => setOwnerEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm bg-white disabled:bg-stone-50"
              >
                {DEPARTMENT_HEADS.map((u) => (
                  <option key={u.email} value={u.email}>
                    {u.name} — {u.department}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Cadence</label>
              <select
                disabled={!canEditDefinition}
                value={taskCadence}
                onChange={(e) => {
                  const c = e.target.value as Cadence;
                  setTaskCadence(c);
                  setTaskPeriodKey(
                    c === 'weekly' ? getISOWeekKey(new Date()) : getMonthKey(new Date())
                  );
                }}
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm bg-white disabled:bg-stone-50"
              >
                <option value="weekly">Weekly Task</option>
                <option value="monthly">Monthly Task</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Assigned Date</label>
              <input
                type="date"
                disabled={!isDirector}
                value={assignedDate}
                onChange={(e) => setAssignedDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm disabled:bg-stone-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Due Date *</label>
              <input
                type="date"
                required
                disabled={!canEditDefinition}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm disabled:bg-stone-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Priority</label>
              <select
                disabled={!canEditDefinition}
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm bg-white disabled:bg-stone-50"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Status</label>
              <select
                disabled={!canEditTask}
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm bg-white disabled:bg-stone-50"
              >
                {(isDirector
                  ? editingTask && (editingTask.status === 'Submitted' || editingTask.status === 'Achieved')
                    ? DIRECTOR_STATUS_OPTIONS
                    : DIRECTOR_STATUS_OPTIONS.filter((s) => s !== 'Achieved')
                  : HEAD_STATUS_OPTIONS
                ).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            {isDirector && (
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={carriedForward}
                    onChange={(e) => setCarriedForward(e.target.checked)}
                    className="rounded border-stone-300 text-[#3D0603] focus:ring-[#3D0603]"
                  />
                  Mark as Carried Forward from prior meeting
                </label>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Update / Remarks
            </label>
            <textarea
              rows={2}
              disabled={!canEditTask}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Progress note, metrics, or blocker..."
              className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm disabled:bg-stone-50 focus:outline-none focus:ring-2 focus:ring-[#3D0603]/20"
            />
          </div>

          {/* Proof Upload */}
          <div className="p-3.5 rounded-xl bg-[#FCF9F4] border border-[#EAE2D8]">
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">
              Supporting Proof (photo / PDF / sheet)
            </label>
            <div className="flex flex-wrap items-center gap-3">
              {canEditTask && (
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#DFD5C8] text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {uploading ? 'Uploading...' : 'Attach File'}
                  <input type="file" className="hidden" onChange={handleFileChange} />
                </label>
              )}
              {proofName ? (
                proofUrl && isSafeProofUrl(proofUrl) ? (
                  <a
                    href={proofUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    download={proofName}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#3D0603] underline"
                  >
                    <Paperclip className="w-3.5 h-3.5" /> {proofName}
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs text-stone-600">
                    <Paperclip className="w-3.5 h-3.5" /> {proofName}
                  </span>
                )
              ) : (
                <span className="text-xs text-stone-400">No proof attached yet</span>
              )}
            </div>
          </div>

          {/* Reviewer Comment */}
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Director Reviewer Comment
            </label>
            <textarea
              rows={2}
              disabled={!isDirector}
              value={reviewerComment}
              onChange={(e) => setReviewerComment(e.target.value)}
              placeholder={isDirector ? 'Approval note or revision feedback...' : 'Visible after Director review'}
              className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm disabled:bg-stone-50 focus:outline-none focus:ring-2 focus:ring-[#3D0603]/20"
            />
          </div>

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {formError}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EFE8DE]">
            <div>
              {editingTask && (isDirector || (isSelfCreatedTask && !isLockedApproved)) && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                Close
              </button>
              {editingTask && isDirector && editingTask.status === 'Submitted' && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={(e) => handleSave(e, 'Achieved')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" /> Approve as Achieved
                </button>
              )}
              {canEditTask && (
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-[#3D0603] hover:bg-[#2A0402] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingTask ? 'Save Changes' : 'Create Task'}
                </button>
              )}
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};
