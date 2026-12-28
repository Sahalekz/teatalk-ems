import React, { useEffect, useState } from 'react';
import {
  Award,
  Calendar,
  Plus,
  Printer,
  Trash2,
  Users,
  ArrowRight,
  ClipboardList,
  X,
} from 'lucide-react';
import { Cadence, MeetingRecord, TaskItem, UserProfile } from '../types';
import {
  formatPeriodLabel,
  formatShortDate,
  getEffectiveStatus,
  getISOWeekKey,
  getMonthKey,
  getStatusBadgeClasses,
  getTodayISO,
  getUserByEmail,
  TEATALK_USERS,
} from '../lib/constants';
import { deleteMeeting, upsertMeeting } from '../lib/store';
import { Avatar, EmptyState, Modal, Pill } from './ui';

interface MeetingsViewProps {
  currentUser: UserProfile;
  meetings: MeetingRecord[];
  tasks: TaskItem[];
  onRefresh: () => Promise<void>;
  onAddTaskFromMeeting: (meetingId: string) => void;
  onEvaluateFromMeeting: (cadence: Cadence, periodKey: string) => void;
  onOpenTask: (task: TaskItem) => void;
}

export const MeetingsView: React.FC<MeetingsViewProps> = ({
  currentUser,
  meetings,
  tasks,
  onRefresh,
  onAddTaskFromMeeting,
  onEvaluateFromMeeting,
  onOpenTask,
}) => {
  const isDirector = currentUser.role === 'director';
  const [typeFilter, setTypeFilter] = useState<'all' | Cadence>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MeetingRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [printingMeetingId, setPrintingMeetingId] = useState<string | null>(null);

  useEffect(() => {
    const handleAfterPrint = () => setPrintingMeetingId(null);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const handlePrintSingle = (meetingId: string) => {
    setPrintingMeetingId(meetingId);
    setTimeout(() => {
      window.print();
    }, 80);
  };

  const handlePrintAll = () => {
    setPrintingMeetingId(null);
    setTimeout(() => {
      window.print();
    }, 50);
  };

  const [title, setTitle] = useState('');
  const [type, setType] = useState<Cadence>('weekly');
  const [meetingDate, setMeetingDate] = useState(getTodayISO());
  const [attendees, setAttendees] = useState<string[]>(TEATALK_USERS.map((u) => u.email));
  const [customAttendee, setCustomAttendee] = useState('');
  const [agenda, setAgenda] = useState('');
  const [discussion, setDiscussion] = useState('');
  const [decisions, setDecisions] = useState('');
  const [nextReviewDate, setNextReviewDate] = useState('');

  const openNew = (defaultType: Cadence = 'weekly') => {
    setEditing(null);
    setType(defaultType);
    setTitle(
      defaultType === 'weekly' ? 'Weekly Management Review' : 'Monthly Heads Evaluation Meeting'
    );
    setMeetingDate(getTodayISO());
    setAttendees(TEATALK_USERS.map((u) => u.email));
    setCustomAttendee('');
    setAgenda('');
    setDiscussion('');
    setDecisions('');
    const next = new Date();
    next.setDate(next.getDate() + (defaultType === 'weekly' ? 7 : 30));
    setNextReviewDate(next.toISOString().slice(0, 10));
    setModalOpen(true);
  };

  const openEdit = (m: MeetingRecord) => {
    setEditing(m);
    setType(m.type);
    setTitle(m.title);
    setMeetingDate(m.meeting_date);
    setAttendees(m.attendees || []);
    setCustomAttendee('');
    setAgenda(m.agenda);
    setDiscussion(m.discussion);
    setDecisions(m.decisions);
    setNextReviewDate(m.next_review_date || '');
    setModalOpen(true);
  };

  const toggleAttendee = (email: string) => {
    setAttendees((prev) =>
      prev.includes(email) ? prev.filter((e) => e !== email) : [...prev, email]
    );
  };

  const addCustomAttendee = () => {
    const cleaned = customAttendee.trim();
    if (!cleaned) return;
    setAttendees((prev) => {
      const exists = prev.some((a) => a.toLowerCase() === cleaned.toLowerCase());
      return exists ? prev : [...prev, cleaned];
    });
    setCustomAttendee('');
  };

  const knownEmails = new Set(TEATALK_USERS.map((u) => u.email.toLowerCase()));
  const extraAttendees = attendees.filter((a) => !knownEmails.has(a.toLowerCase()));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isDirector) return;
    setSaving(true);
    try {
      const [y, m, d] = meetingDate.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      const period_key = type === 'weekly' ? getISOWeekKey(dt) : getMonthKey(dt);
      await upsertMeeting(
        {
          id: editing?.id,
          title: title.trim(),
          type,
          meeting_date: meetingDate,
          period_key,
          attendees,
          agenda: agenda.trim(),
          discussion: discussion.trim(),
          decisions: decisions.trim(),
          next_review_date: nextReviewDate || null,
          created_by: editing?.created_by || currentUser.email,
        },
        currentUser
      );
      await onRefresh();
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing || !isDirector) return;
    if (!confirm(`Delete meeting "${editing.title}"?`)) return;
    await deleteMeeting(editing, currentUser);
    await onRefresh();
    setModalOpen(false);
  };

  const filtered = meetings
    .filter((m) => typeFilter === 'all' || m.type === typeFilter)
    .sort((a, b) => b.meeting_date.localeCompare(a.meeting_date));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-bold text-[#24120F] tracking-tight">
            Weekly &amp; Monthly Meetings
          </h1>
          <p className="text-sm text-stone-500 mt-0.5">
            Record minutes, decisions, follow-up tasks, and evaluate performance at each review.
          </p>
        </div>

        <div className="flex items-center gap-2 no-print">
          {filtered.length > 0 && (
            <button
              onClick={handlePrintAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE2D8] bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print All
            </button>
          )}
          {isDirector && (
            <button
              onClick={() => openNew('weekly')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3D0603] hover:bg-[#2A0402] text-white text-xs font-semibold cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" /> Log Meeting
            </button>
          )}
        </div>
      </div>

      {/* Type filter */}
      <div className="inline-flex p-0.5 rounded-xl bg-white border border-[#EAE2D8] shadow-2xs no-print">
        {(['all', 'weekly', 'monthly'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTypeFilter(t)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
              typeFilter === t ? 'bg-[#3D0603] text-[#F9B128]' : 'text-stone-600 hover:text-[#3D0603]'
            }`}
          >
            {t === 'all' ? 'All Meetings' : `${t} Reviews`}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="w-5 h-5" />}
          title="No meetings recorded yet"
          description="Log your first weekly or monthly review meeting to capture minutes and evaluate performance."
          action={
            isDirector ? (
              <button
                onClick={() => openNew('weekly')}
                className="px-3.5 py-2 rounded-xl bg-[#3D0603] text-white text-xs font-semibold cursor-pointer"
              >
                Log Meeting
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((m) => {
            const linkedTasks = tasks.filter((t) => t.meeting_id === m.id);
            const hideOnPrint = printingMeetingId !== null && printingMeetingId !== m.id;
            return (
              <div
                key={m.id}
                className={`bg-white rounded-2xl border border-[#EAE2D8] shadow-2xs overflow-hidden print-card ${
                  hideOnPrint ? 'no-print' : ''
                }`}
              >
                {/* Print-only Teatalk official minutes header */}
                <div className="print-only px-6 pt-5 pb-3 border-b-2 border-[#3D0603]">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <img
                        src="/teatalk-logo.png"
                        alt="Teatalk"
                        className="w-12 h-12 object-contain"
                      />
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-[#C47B0A]">
                          Teatalk — Official Record
                        </p>
                        <h2 className="text-lg font-extrabold text-[#3D0603] leading-tight">
                          Meeting Minutes
                        </h2>
                      </div>
                    </div>
                    <div className="text-right text-[11px] text-stone-600">
                      <p className="font-bold text-stone-900">
                        {m.type === 'monthly' ? 'Monthly Review' : 'Weekly Meeting'}
                      </p>
                      <p>Date: {formatShortDate(m.meeting_date)}</p>
                      <p>Period: {formatPeriodLabel(m.type, m.period_key)}</p>
                    </div>
                  </div>
                </div>

                <div className="px-5 py-4 border-b border-[#F3ECE2] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[#FCF9F4]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill
                        className={
                          m.type === 'monthly'
                            ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                            : 'bg-[#FEF6E5] text-[#3D0603] border-[#F3D295]'
                        }
                      >
                        {m.type === 'monthly' ? 'Monthly Review' : 'Weekly Meeting'}
                      </Pill>
                      <span className="text-xs text-stone-500 inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" /> {formatShortDate(m.meeting_date)}
                      </span>
                      <span className="text-xs text-stone-400">
                        • {formatPeriodLabel(m.type, m.period_key)}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[#24120F] mt-1.5">{m.title}</h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 no-print">
                    <button
                      onClick={() => handlePrintSingle(m.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-stone-50 text-stone-700 border border-[#DFD5C8] text-xs font-semibold cursor-pointer"
                      title="Print or save PDF of this meeting minute"
                    >
                      <Printer className="w-3.5 h-3.5" /> Print
                    </button>
                    <button
                      onClick={() => onEvaluateFromMeeting(m.type, m.period_key)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FEF3C7] hover:bg-amber-200/70 text-[#92400E] border border-amber-200 text-xs font-semibold cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5" /> Evaluate Scores
                    </button>
                    {isDirector && (
                      <>
                        <button
                          onClick={() => onAddTaskFromMeeting(m.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-stone-50 text-stone-700 border border-[#DFD5C8] text-xs font-semibold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Task
                        </button>
                        <button
                          onClick={() => openEdit(m)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#3D0603] hover:bg-[#FEF6E5] cursor-pointer"
                        >
                          Edit
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-7 space-y-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-stone-500 inline-flex items-center gap-1 mr-1">
                        <Users className="w-3.5 h-3.5" /> Attendees:
                      </span>
                      {m.attendees.map((email) => {
                        const u = getUserByEmail(email);
                        return (
                          <span
                            key={email}
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-stone-100 text-xs text-stone-700"
                          >
                            <Avatar user={u} name={u?.name || email} size="sm" />
                            <span>{u?.name.split(' ')[0] || email}</span>
                          </span>
                        );
                      })}
                    </div>

                    {m.agenda && (
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                          Agenda
                        </p>
                        <p className="text-xs text-stone-700 whitespace-pre-line mt-1 leading-relaxed">
                          {m.agenda}
                        </p>
                      </div>
                    )}

                    {m.discussion && (
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                          Key Discussion
                        </p>
                        <p className="text-xs text-stone-700 whitespace-pre-line mt-1 leading-relaxed">
                          {m.discussion}
                        </p>
                      </div>
                    )}

                    {m.decisions && (
                      <div className="p-3 rounded-xl bg-[#FCF7F1] border border-[#F2DFC2]">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#3D0603]">
                          Decisions Made
                        </p>
                        <p className="text-xs text-stone-800 whitespace-pre-line mt-1 leading-relaxed">
                          {m.decisions}
                        </p>
                      </div>
                    )}

                    {m.next_review_date && (
                      <p className="text-xs text-stone-500">
                        Next review date:{' '}
                        <span className="font-semibold text-stone-800">
                          {formatShortDate(m.next_review_date)}
                        </span>
                      </p>
                    )}
                  </div>

                  {/* Linked action items */}
                  <div className="lg:col-span-5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 mb-2">
                      Action Items ({linkedTasks.length})
                    </p>
                    {linkedTasks.length === 0 ? (
                      <div className="p-4 rounded-xl border border-dashed border-[#DFD5C8] text-xs text-stone-400 text-center">
                        No tasks linked to this meeting yet.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {linkedTasks.map((t) => {
                          const owner = getUserByEmail(t.owner_email);
                          const eff = getEffectiveStatus(t);
                          return (
                            <button
                              key={t.id}
                              onClick={() => onOpenTask(t)}
                              className="w-full text-left p-3 rounded-xl border border-[#EFE8DC] hover:border-[#3D0603] hover:bg-[#FCF9F4] transition cursor-pointer flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-stone-800 truncate">
                                  {t.title}
                                </p>
                                <p className="text-[11px] text-stone-500 mt-0.5">
                                  {owner?.name.split(' ')[0]} • Due {formatShortDate(t.due_date)}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <Pill className={getStatusBadgeClasses(eff)}>{eff}</Pill>
                                <ArrowRight className="w-3.5 h-3.5 text-stone-300 no-print" />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Print-only Filing & Sign-off Footer */}
                <div className="print-only px-6 py-4 border-t border-stone-300 mt-2">
                  <div className="grid grid-cols-2 gap-8 pt-6 text-[11px] text-stone-600">
                    <div>
                      <div className="border-t border-stone-400 pt-1.5 font-semibold text-stone-800">
                        Director / Chair Signature
                      </div>
                      <p className="text-[10px] text-stone-500 mt-0.5">
                        Recorded by: {getUserByEmail(m.created_by)?.name || m.created_by}
                      </p>
                    </div>
                    <div>
                      <div className="border-t border-stone-400 pt-1.5 font-semibold text-stone-800">
                        Filing Date / Acknowledgement
                      </div>
                      <p className="text-[10px] text-stone-500 mt-0.5">
                        Printed: {new Date().toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Meeting Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Meeting Record' : 'Log Weekly / Monthly Meeting'}
        subtitle="Capture attendees, agenda, minutes, decisions, and next review date."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">Meeting Title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm focus:outline-none focus:ring-2 focus:ring-[#3D0603]/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as Cadence)}
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm bg-white"
              >
                <option value="weekly">Weekly Meeting</option>
                <option value="monthly">Monthly Review</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Meeting Date *</label>
              <input
                type="date"
                required
                value={meetingDate}
                onChange={(e) => setMeetingDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Next Review Date</label>
              <input
                type="date"
                value={nextReviewDate}
                onChange={(e) => setNextReviewDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">Attendees</label>
            <div className="flex flex-wrap gap-2">
              {TEATALK_USERS.map((u) => {
                const active = attendees.includes(u.email);
                return (
                  <button
                    type="button"
                    key={u.email}
                    onClick={() => toggleAttendee(u.email)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                      active
                        ? 'bg-[#3D0603] text-white border-[#3D0603]'
                        : 'bg-white text-stone-600 border-[#DFD5C8] hover:bg-stone-50'
                    }`}
                  >
                    {u.name}
                  </button>
                );
              })}
            </div>

            {extraAttendees.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {extraAttendees.map((name) => (
                  <span
                    key={name}
                    className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full text-xs font-medium bg-[#FEF6E5] text-[#3D0603] border border-[#F3D295]"
                  >
                    {name}
                    <button
                      type="button"
                      onClick={() => toggleAttendee(name)}
                      className="p-0.5 rounded-full hover:bg-[#F3D295]/60 cursor-pointer"
                      aria-label={`Remove ${name}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex gap-2 mt-2.5">
              <input
                type="text"
                value={customAttendee}
                onChange={(e) => setCustomAttendee(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomAttendee();
                  }
                }}
                placeholder="Add attendee manually (e.g., Outlet Manager)..."
                className="flex-1 px-3 py-1.5 rounded-xl border border-[#DFD5C8] text-xs focus:outline-none focus:ring-2 focus:ring-[#3D0603]/20"
              />
              <button
                type="button"
                onClick={addCustomAttendee}
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-stone-50 text-[#3D0603] border border-[#DFD5C8] text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">Agenda</label>
            <textarea
              rows={2}
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
              placeholder="1. Outlet sales review&#10;2. Kitchen wastage..."
              className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">Key Discussion</label>
            <textarea
              rows={3}
              value={discussion}
              onChange={(e) => setDiscussion(e.target.value)}
              placeholder="Summary of discussion points..."
              className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">Decisions Made</label>
            <textarea
              rows={2}
              value={decisions}
              onChange={(e) => setDecisions(e.target.value)}
              placeholder="Approved actions, targets, or carry-forwards..."
              className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm"
            />
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[#EFE8DE]">
            <div>
              {editing && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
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
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-[#3D0603] hover:bg-[#2A0402] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Meeting'}
              </button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};
