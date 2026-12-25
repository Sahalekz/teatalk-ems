import React, { useState } from 'react';
import { Award, Edit3, Printer, TrendingDown, TrendingUp } from 'lucide-react';
import {
  Cadence,
  DepartmentReport,
  PerformanceEvaluation,
  TaskItem,
  UserProfile,
} from '../types';
import {
  computeAutoEvalStats,
  DEPARTMENT_HEADS,
  formatPeriodLabel,
  getAdjacentPeriodKey,
  getGradeBadgeClasses,
  getGradeFromScore,
  KPI_GUIDES,
} from '../lib/constants';
import { upsertEvaluation } from '../lib/store';
import { Avatar, Modal, PeriodSelector, Pill } from './ui';

interface EvaluationsViewProps {
  currentUser: UserProfile;
  cadence: Cadence;
  periodKey: string;
  onCadenceChange: (c: Cadence) => void;
  onPeriodKeyChange: (k: string) => void;
  onJumpCurrent: () => void;
  tasks: TaskItem[];
  reports: DepartmentReport[];
  evaluations: PerformanceEvaluation[];
  onRefresh: () => Promise<void>;
}

export const EvaluationsView: React.FC<EvaluationsViewProps> = ({
  currentUser,
  cadence,
  periodKey,
  onCadenceChange,
  onPeriodKeyChange,
  onJumpCurrent,
  tasks,
  reports,
  evaluations,
  onRefresh,
}) => {
  const isDirector = currentUser.role === 'director';
  const prevKey = getAdjacentPeriodKey(cadence, periodKey, -1);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedHead, setSelectedHead] = useState<UserProfile | null>(null);
  const [saving, setSaving] = useState(false);

  const [taskScore, setTaskScore] = useState(0);
  const [kpiScore, setKpiScore] = useState(20);
  const [reportScore, setReportScore] = useState(12);
  const [followupScore, setFollowupScore] = useState(12);
  const [comments, setComments] = useState('');
  const [correctiveActions, setCorrectiveActions] = useState('');
  const [nextTargets, setNextTargets] = useState('');

  const openEvalModal = (head: UserProfile) => {
    const auto = computeAutoEvalStats(head.email, cadence, periodKey, tasks, reports);
    const existing = evaluations.find(
      (e) =>
        e.subject_email.toLowerCase() === head.email.toLowerCase() &&
        e.cadence === cadence &&
        e.period_key === periodKey
    );
    setSelectedHead(head);
    setTaskScore(auto.suggested_task_score);
    setKpiScore(existing ? existing.kpi_score : 22);
    setReportScore(existing ? existing.report_score : auto.suggested_report_score);
    setFollowupScore(existing ? existing.followup_score : 12);
    setComments(existing?.comments || '');
    setCorrectiveActions(existing?.corrective_actions || '');
    setNextTargets(existing?.next_targets || '');
    setModalOpen(true);
  };

  const liveModalTotal = Number(
    (
      Number(taskScore) +
      Number(kpiScore) +
      Number(reportScore) +
      Number(followupScore)
    ).toFixed(1)
  );
  const liveModalGrade = getGradeFromScore(liveModalTotal);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHead || !isDirector) return;
    setSaving(true);
    try {
      const auto = computeAutoEvalStats(selectedHead.email, cadence, periodKey, tasks, reports);
      const existing = evaluations.find(
        (ev) =>
          ev.subject_email.toLowerCase() === selectedHead.email.toLowerCase() &&
          ev.cadence === cadence &&
          ev.period_key === periodKey
      );
      await upsertEvaluation(
        {
          id: existing?.id,
          subject_email: selectedHead.email,
          evaluator_email: currentUser.email,
          cadence,
          period_key: periodKey,
          task_score: Number(taskScore),
          kpi_score: Math.min(30, Math.max(0, Number(kpiScore))),
          report_score: Math.min(15, Math.max(0, Number(reportScore))),
          followup_score: Math.min(15, Math.max(0, Number(followupScore))),
          total_score: liveModalTotal,
          grade: liveModalGrade,
          comments: comments.trim(),
          corrective_actions: correctiveActions.trim(),
          next_targets: nextTargets.trim(),
          auto_stats: auto,
          status: 'Finalized',
        },
        currentUser
      );
      await onRefresh();
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#24120F] tracking-tight">
            Performance Evaluations (100 Marks)
          </h1>
          <p className="text-sm text-stone-500 mt-0.5">
            Transparent scorecards for all department heads — auto-calculated task completion +
            Director review.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PeriodSelector
            cadence={cadence}
            periodKey={periodKey}
            onCadenceChange={onCadenceChange}
            onPeriodKeyChange={onPeriodKeyChange}
            onJumpCurrent={onJumpCurrent}
          />
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE2D8] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer no-print"
          >
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </button>
        </div>
      </div>

      {/* Print Header */}
      <div className="print-only mb-4 pb-3 border-b border-stone-300">
        <div className="flex items-center gap-3">
          <img src="/teatalk-logo.png" alt="Teatalk" className="w-10 h-10 object-contain" />
          <div>
            <h2 className="text-xl font-bold text-[#3D0603]">
              Teatalk — {cadence === 'monthly' ? 'Monthly' : 'Weekly'} Evaluation Report
            </h2>
            <p className="text-xs text-stone-600 mt-0.5">
              Period: {formatPeriodLabel(cadence, periodKey)} • Generated {new Date().toLocaleDateString()}
            </p>
          </div>
        </div>
      </div>

      {/* Scorecards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {DEPARTMENT_HEADS.map((head) => {
          const auto = computeAutoEvalStats(head.email, cadence, periodKey, tasks, reports);
          const ev = evaluations.find(
            (x) =>
              x.subject_email.toLowerCase() === head.email.toLowerCase() &&
              x.cadence === cadence &&
              x.period_key === periodKey
          );
          const prevEv = evaluations.find(
            (x) =>
              x.subject_email.toLowerCase() === head.email.toLowerCase() &&
              x.cadence === cadence &&
              x.period_key === prevKey
          );
          const taskVal = auto.suggested_task_score;
          const kpiVal = ev ? ev.kpi_score : 0;
          const repVal = ev ? ev.report_score : auto.suggested_report_score;
          const folVal = ev ? ev.followup_score : 0;
          const total = Number((taskVal + kpiVal + repVal + folVal).toFixed(1));
          const grade = getGradeFromScore(total);
          const delta = prevEv ? Number((total - prevEv.total_score).toFixed(1)) : null;
          const isMe = head.email === currentUser.email;

          return (
            <div
              key={head.email}
              className={`bg-white rounded-2xl border shadow-2xs overflow-hidden flex flex-col print-card ${
                isMe ? 'border-[#3D0603] ring-1 ring-[#3D0603]/15' : 'border-[#EAE2D8]'
              }`}
            >
              {/* Top */}
              <div className="p-5 bg-[#FCF9F4] border-b border-[#EFE8DE]">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar user={head} size="lg" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-sm font-bold text-stone-900 truncate">{head.name}</h3>
                        {isMe && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#3D0603] text-white">
                            You
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-stone-500 truncate">{head.department}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-2xl font-extrabold font-display text-[#24120F] leading-none">
                      {total}
                      <span className="text-xs font-normal text-stone-400">/100</span>
                    </p>
                    <div className="mt-1.5">
                      <Pill className={getGradeBadgeClasses(grade)}>{grade}</Pill>
                    </div>
                  </div>
                </div>

                {delta !== null && (
                  <div className="mt-3 flex items-center gap-1.5 text-xs">
                    {delta >= 0 ? (
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5 text-rose-600" />
                    )}
                    <span
                      className={`font-semibold ${delta >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}
                    >
                      {delta >= 0 ? '+' : ''}
                      {delta} marks
                    </span>
                    <span className="text-stone-400">vs previous {cadence === 'weekly' ? 'week' : 'month'} ({prevEv?.total_score})</span>
                  </div>
                )}
              </div>

              {/* 4-Category Breakdown */}
              <div className="p-5 space-y-3 flex-1">
                {[
                  {
                    label: 'Task Completion (Auto)',
                    value: taskVal,
                    max: 40,
                    hint: `${auto.achieved_tasks}/${auto.total_tasks} approved`,
                  },
                  {
                    label: 'Department KPI Achievement',
                    value: kpiVal,
                    max: 30,
                    hint: ev ? 'Director scored' : 'Not scored yet',
                  },
                  {
                    label: 'Report Submission',
                    value: repVal,
                    max: 15,
                    hint: `${auto.reports_submitted} submitted`,
                  },
                  {
                    label: 'Follow-up & Responsibility',
                    value: folVal,
                    max: 15,
                    hint: ev ? 'Director scored' : 'Not scored yet',
                  },
                ].map((cat) => (
                  <div key={cat.label}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-stone-700">{cat.label}</span>
                      <span className="font-bold text-stone-900">
                        {cat.value}
                        <span className="text-stone-400 font-normal">/{cat.max}</span>
                      </span>
                    </div>
                    <div className="h-1.5 bg-stone-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, (cat.value / cat.max) * 100)}%`,
                          backgroundColor: head.accent_color,
                        }}
                      />
                    </div>
                    <p className="text-[10px] text-stone-400 mt-0.5">{cat.hint}</p>
                  </div>
                ))}

                {/* Comments / Actions */}
                <div className="pt-3 mt-3 border-t border-[#F3ECE2] space-y-2 text-xs">
                  <div>
                    <p className="font-semibold text-stone-500 text-[10px] uppercase tracking-wider">
                      Director Review
                    </p>
                    <p className="text-stone-700 mt-0.5">
                      {ev?.comments || 'Pending evaluation for this period.'}
                    </p>
                  </div>
                  {ev?.corrective_actions && (
                    <div>
                      <p className="font-semibold text-amber-700 text-[10px] uppercase tracking-wider">
                        Corrective Actions
                      </p>
                      <p className="text-stone-700 mt-0.5">{ev.corrective_actions}</p>
                    </div>
                  )}
                  {ev?.next_targets && (
                    <div>
                      <p className="font-semibold text-[#3D0603] text-[10px] uppercase tracking-wider">
                        Next Targets
                      </p>
                      <p className="text-stone-700 mt-0.5">{ev.next_targets}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Footer Action */}
              {isDirector && (
                <div className="px-5 py-3 bg-[#FCF9F4] border-t border-[#EFE8DE] no-print">
                  <button
                    onClick={() => openEvalModal(head)}
                    className="w-full py-2 px-3 rounded-xl bg-[#3D0603] hover:bg-[#2A0402] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> {ev ? 'Update Evaluation' : 'Score Head'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* PDF §6 Transparent Scoring Guide & Grade Bands */}
      <div className="bg-white rounded-2xl border border-[#EAE2D8] p-5 shadow-2xs print-card">
        <div className="flex items-center gap-2 mb-3">
          <Award className="w-4 h-4 text-[#C47B0A]" />
          <h2 className="text-sm font-bold text-[#24120F]">
            Scoring Framework &amp; Grade Scale (Visible to All)
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { range: '90–100', label: 'Excellent' as const },
            { range: '80–89', label: 'Very Good' as const },
            { range: '70–79', label: 'Good' as const },
            { range: '60–69', label: 'Needs Improvement' as const },
            { range: 'Below 60', label: 'Poor' as const },
          ].map((g) => (
            <div
              key={g.label}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FCF9F4] border border-[#EFE8DC]"
            >
              <span className="text-xs font-bold text-stone-800">{g.range}</span>
              <Pill className={getGradeBadgeClasses(g.label)}>{g.label}</Pill>
            </div>
          ))}
        </div>
      </div>

      {/* Evaluation Modal (Director Only) */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Evaluate ${selectedHead?.name || ''}`}
        subtitle={`${formatPeriodLabel(cadence, periodKey)} • ${selectedHead?.department || ''}`}
      >
        {selectedHead && (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="p-4 rounded-xl bg-[#FCF7F1] border border-[#F2DFC2] flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-[#3D0603]">Live Total Score</p>
                <p className="text-[11px] text-stone-600 mt-0.5">
                  Task completion is auto-calculated from approved tasks.
                </p>
              </div>
              <div className="text-right">
                <p className="text-3xl font-extrabold font-display text-[#3D0603] leading-none">
                  {liveModalTotal}
                  <span className="text-sm font-normal text-stone-500">/100</span>
                </p>
                <div className="mt-1">
                  <Pill className={getGradeBadgeClasses(liveModalGrade)}>{liveModalGrade}</Pill>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Task Completion (0–40, Auto)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={40}
                  readOnly
                  value={taskScore}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] bg-stone-50 text-sm font-semibold text-stone-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Department KPI Achievement (0–30)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={30}
                  required
                  value={kpiScore}
                  onChange={(e) => setKpiScore(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm font-semibold"
                />
                <p className="text-[10px] text-stone-400 mt-1">{KPI_GUIDES[selectedHead.email]}</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Report Submission (0–15)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={15}
                  required
                  value={reportScore}
                  onChange={(e) => setReportScore(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Follow-up &amp; Responsibility (0–15)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={15}
                  required
                  value={followupScore}
                  onChange={(e) => setFollowupScore(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Director&apos;s Comments
              </label>
              <textarea
                rows={2}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="Key strengths, observations, feedback..."
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Corrective Actions
                </label>
                <textarea
                  rows={2}
                  value={correctiveActions}
                  onChange={(e) => setCorrectiveActions(e.target.value)}
                  placeholder="Delays or issues to resolve..."
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Next Period Targets
                </label>
                <textarea
                  rows={2}
                  value={nextTargets}
                  onChange={(e) => setNextTargets(e.target.value)}
                  placeholder="Priorities for next review..."
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#EFE8DE]">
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
                {saving ? 'Saving...' : 'Finalize Evaluation'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
