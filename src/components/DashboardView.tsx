import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  ListChecks,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Cadence,
  DepartmentReport,
  NavTab,
  PerformanceEvaluation,
  TaskItem,
  UserProfile,
} from '../types';
import {
  computeAutoEvalStats,
  computeTaskStats,
  DEPARTMENT_HEADS,
  formatPeriodLabel,
  formatShortDate,
  getAdjacentPeriodKey,
  getEffectiveStatus,
  getGradeBadgeClasses,
  getGradeFromScore,
  getStatusBadgeClasses,
  getUserByEmail,
} from '../lib/constants';
import { Avatar, PeriodSelector, Pill } from './ui';

interface DashboardProps {
  currentUser: UserProfile;
  cadence: Cadence;
  periodKey: string;
  onCadenceChange: (c: Cadence) => void;
  onPeriodKeyChange: (k: string) => void;
  onJumpCurrent: () => void;
  tasks: TaskItem[];
  reports: DepartmentReport[];
  evaluations: PerformanceEvaluation[];
  onNavigate: (tab: NavTab) => void;
  onOpenTask: (task: TaskItem) => void;
}

export const DashboardView: React.FC<DashboardProps> = ({
  currentUser,
  cadence,
  periodKey,
  onCadenceChange,
  onPeriodKeyChange,
  onJumpCurrent,
  tasks,
  reports,
  evaluations,
  onNavigate,
  onOpenTask,
}) => {
  const [showAll, setShowAll] = useState(false);

  const isDirector = currentUser.role === 'director';
  const periodTasks = showAll
    ? tasks
    : tasks.filter((t) => t.cadence === cadence && t.period_key === periodKey);
  const myPeriodTasks = periodTasks.filter(
    (t) => t.owner_email.toLowerCase() === currentUser.email.toLowerCase()
  );
  const scopedPeriodTasks = isDirector ? periodTasks : myPeriodTasks;
  const stats = computeTaskStats(scopedPeriodTasks);

  const prevKey = getAdjacentPeriodKey(cadence, periodKey, -1);

  const handleCadenceSelect = (next: Cadence) => {
    setShowAll(false);
    onCadenceChange(next);
  };

  // Action tracker: carried-forward or overdue tasks (all for Director, own-only for Heads)
  const actionTrackerTasks = tasks
    .filter((t) => {
      if (!isDirector && t.owner_email.toLowerCase() !== currentUser.email.toLowerCase()) {
        return false;
      }
      const eff = getEffectiveStatus(t);
      return t.status !== 'Achieved' && (eff === 'Overdue' || t.carried_forward);
    })
    .slice(0, 6);

  // Transparent team performance leaderboard (everyone sees self + others!)
  const leaderboard = DEPARTMENT_HEADS.map((head) => {
    const headTasks = periodTasks.filter(
      (t) => t.owner_email.toLowerCase() === head.email.toLowerCase()
    );
    const hStats = computeTaskStats(headTasks);
    let totalScore = 0;
    let prevScore = 0;
    let hasEval = false;
    let delta: number | null = null;
    let reportsSubmitted = 0;
    let weeklyScore = 0;
    let monthlyScore = 0;

    if (showAll) {
      const headEvals = evaluations.filter(
        (e) => e.subject_email.toLowerCase() === head.email.toLowerCase()
      );
      const weeklyEvals = headEvals
        .filter((e) => e.cadence === 'weekly')
        .sort((a, b) => b.period_key.localeCompare(a.period_key));
      const monthlyEvals = headEvals
        .filter((e) => e.cadence === 'monthly')
        .sort((a, b) => b.period_key.localeCompare(a.period_key));

      const taskScoreAll =
        hStats.total > 0 ? Number(((hStats.achieved / hStats.total) * 40).toFixed(1)) : 0;
      const headReports = reports.filter(
        (r) =>
          r.owner_email.toLowerCase() === head.email.toLowerCase() &&
          (r.status === 'Submitted' || r.status === 'Reviewed')
      );
      reportsSubmitted = headReports.length;

      if (headEvals.length > 0) {
        hasEval = true;
        const avgKpi =
          headEvals.reduce((sum, e) => sum + e.kpi_score, 0) / headEvals.length;
        const avgRep =
          headEvals.reduce((sum, e) => sum + e.report_score, 0) / headEvals.length;
        const avgFol =
          headEvals.reduce((sum, e) => sum + e.followup_score, 0) / headEvals.length;
        totalScore = Number((taskScoreAll + avgKpi + avgRep + avgFol).toFixed(1));
      } else {
        const repBonus = reportsSubmitted > 0 ? 15 : 0;
        totalScore = Number((taskScoreAll + repBonus).toFixed(1));
      }

      weeklyScore = weeklyEvals[0]?.total_score ?? 0;
      monthlyScore = monthlyEvals[0]?.total_score ?? 0;
    } else {
      const evalRec = evaluations.find(
        (e) =>
          e.subject_email.toLowerCase() === head.email.toLowerCase() &&
          e.cadence === cadence &&
          e.period_key === periodKey
      );
      const prevEval = evaluations.find(
        (e) =>
          e.subject_email.toLowerCase() === head.email.toLowerCase() &&
          e.cadence === cadence &&
          e.period_key === prevKey
      );
      const auto = computeAutoEvalStats(head.email, cadence, periodKey, tasks, reports);

      // Live total: use saved evaluation score if present, otherwise preview score from auto stats
      totalScore = evalRec
        ? Number(
            (
              auto.suggested_task_score +
              evalRec.kpi_score +
              evalRec.report_score +
              evalRec.followup_score
            ).toFixed(1)
          )
        : Number((auto.suggested_task_score + auto.suggested_report_score).toFixed(1));
      prevScore = prevEval?.total_score ?? 0;
      hasEval = Boolean(evalRec);
      delta = prevEval ? Number((totalScore - prevEval.total_score).toFixed(1)) : null;
      reportsSubmitted = auto.reports_submitted;
    }

    const grade = getGradeFromScore(totalScore);

    return {
      head,
      stats: hStats,
      totalScore,
      prevScore,
      weeklyScore,
      monthlyScore,
      hasEval,
      grade,
      delta,
      reportsSubmitted,
    };
  }).sort((a, b) => b.totalScore - a.totalScore);

  const chartData = leaderboard.map((row) =>
    showAll
      ? {
          name: row.head.name.split(' ')[0],
          Weekly: row.weeklyScore,
          Monthly: row.monthlyScore,
        }
      : {
          name: row.head.name.split(' ')[0],
          Current: row.totalScore,
          Previous: row.prevScore,
        }
  );

  const kpiCards = [
    {
      label: isDirector ? 'Total Tasks' : 'My Tasks',
      value: stats.total,
      sub: showAll
        ? isDirector
          ? 'All weekly & monthly tasks'
          : 'All your weekly & monthly tasks'
        : isDirector
        ? 'All assigned this period'
        : 'Assigned to you or self-added',
      icon: ListChecks,
      tone: 'text-stone-700 bg-stone-100',
    },
    {
      label: 'Achieved',
      value: stats.achieved,
      sub: 'Approved by Director',
      icon: CheckCircle2,
      tone: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Pending',
      value: stats.pending,
      sub: 'Awaiting completion / review',
      icon: Clock,
      tone: 'text-amber-700 bg-amber-50',
    },
    {
      label: 'Overdue',
      value: stats.overdue,
      sub: 'Past due deadline',
      icon: AlertTriangle,
      tone: 'text-rose-700 bg-rose-50',
    },
    {
      label: 'Completion Rate',
      value: `${stats.completionRate}%`,
      sub: 'Achieved ÷ total × 100',
      icon: TrendingUp,
      tone: 'text-[#3D0603] bg-[#FEF6E5]',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#24120F] tracking-tight">
            {currentUser.role === 'director'
              ? 'Executive Dashboard'
              : `Welcome, ${currentUser.name.split(' ')[0]}`}
          </h1>
          <p className="text-sm text-stone-500 mt-0.5">
            {showAll ? 'All tasks (Weekly & Monthly)' : formatPeriodLabel(cadence, periodKey)}
          </p>
        </div>
        <PeriodSelector
          cadence={cadence}
          periodKey={periodKey}
          onCadenceChange={handleCadenceSelect}
          onPeriodKeyChange={onPeriodKeyChange}
          onJumpCurrent={onJumpCurrent}
          showAllOption
          isAllSelected={showAll}
          onSelectAll={() => setShowAll(true)}
        />
      </div>

      {/* 5 Core PDF §2 Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        {kpiCards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="bg-white rounded-2xl border border-[#EAE2D8] p-4 shadow-2xs print-card"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium text-stone-500">{c.label}</span>
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${c.tone}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-bold font-display text-[#24120F] tracking-tight">
                {c.value}
              </p>
              <p className="text-[11px] text-stone-400 mt-1">{c.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Transparent Team Performance + Comparison Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Leaderboard */}
        <div className="xl:col-span-7 bg-white rounded-2xl border border-[#EAE2D8] shadow-2xs overflow-hidden print-card">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#EFE8DE]">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#C47B0A]" />
              <h2 className="text-sm font-bold text-[#24120F]">
                Department Head Performance (
                {showAll ? 'All — Weekly & Monthly' : cadence === 'weekly' ? 'Weekly' : 'Monthly'})
              </h2>
            </div>
            <button
              onClick={() => onNavigate('evaluations')}
              className="text-xs font-semibold text-[#3D0603] hover:underline inline-flex items-center gap-1 cursor-pointer no-print"
            >
              Full Scorecards <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-[#F3ECE2]">
            {leaderboard.map((row, idx) => {
              const isMe = row.head.email === currentUser.email;
              return (
                <div
                  key={row.head.email}
                  className={`p-4 sm:px-5 transition ${isMe ? 'bg-[#FCF6EC]' : 'hover:bg-[#FCF9F4]'}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xs font-bold text-stone-400 w-4 shrink-0">
                        #{idx + 1}
                      </span>
                      <Avatar user={row.head} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-stone-900 truncate">
                            {row.head.name}
                          </p>
                          {isMe && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#3D0603] text-white">
                              You
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-500 truncate">{row.head.department}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right hidden sm:block">
                        <p className="text-[11px] text-stone-400">
                          {row.stats.achieved}/{row.stats.total} approved
                        </p>
                        {row.delta !== null && (
                          <p
                            className={`text-[11px] font-semibold ${
                              row.delta >= 0 ? 'text-emerald-700' : 'text-rose-600'
                            }`}
                          >
                            {row.delta >= 0 ? '+' : ''}
                            {row.delta} vs prev
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold font-display text-[#24120F] leading-none">
                          {row.totalScore}
                          <span className="text-xs font-normal text-stone-400">/100</span>
                        </p>
                        <div className="mt-1">
                          <Pill className={getGradeBadgeClasses(row.grade)}>{row.grade}</Pill>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-3 flex items-center gap-3">
                    <div className="flex-1 h-2 bg-stone-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, row.totalScore)}%`,
                          backgroundColor: row.head.accent_color,
                        }}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-stone-500 w-24 text-right">
                      {row.stats.completionRate}% tasks done
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Comparison Chart */}
        <div className="xl:col-span-5 bg-white rounded-2xl border border-[#EAE2D8] shadow-2xs p-5 flex flex-col print-card">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-[#24120F]">
              {showAll
                ? 'Weekly vs Monthly Score'
                : `Current vs Previous ${cadence === 'weekly' ? 'Week' : 'Month'}`}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              100-mark score comparison across department heads
            </p>
          </div>
          <div className="flex-1 min-h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DE" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: '#57534E' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#78716C' }}
                  axisLine={false}
                  tickLine={false}
                  width={32}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #EAE2D8',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.08)',
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey={showAll ? 'Weekly' : 'Previous'}
                  fill="#F9B128"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={32}
                />
                <Bar
                  dataKey={showAll ? 'Monthly' : 'Current'}
                  fill="#3D0603"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center justify-center gap-5 mt-2 text-xs text-stone-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#F9B128]" />{' '}
              {showAll ? 'Weekly' : 'Previous'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#3D0603]" />{' '}
              {showAll ? 'Monthly' : 'Current'}
            </span>
          </div>
        </div>
      </div>

      {/* Action Tracker: Carried-Forward & Overdue Items */}
      <div className="bg-white rounded-2xl border border-[#EAE2D8] shadow-2xs overflow-hidden print-card">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#EFE8DE]">
          <div>
            <h2 className="text-sm font-bold text-[#24120F]">
              {isDirector
                ? 'Action Tracker — Carried Forward & Overdue'
                : 'My Action Tracker — Carried Forward & Overdue'}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Unfinished items remain visible automatically until approved by the Director.
            </p>
          </div>
          <button
            onClick={() => onNavigate('tasks')}
            className="text-xs font-semibold text-[#3D0603] hover:underline inline-flex items-center gap-1 cursor-pointer no-print"
          >
            View All Tasks <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {actionTrackerTasks.length === 0 ? (
          <div className="p-8 text-center text-sm text-emerald-700 font-medium">
            All caught up! No overdue or carried-forward items.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-[11px] uppercase tracking-wider text-stone-400 bg-[#FCF9F4] border-b border-[#EFE8DE]">
                  <th className="py-2.5 px-5 font-semibold">Task / Decision</th>
                  <th className="py-2.5 px-4 font-semibold">Owner</th>
                  <th className="py-2.5 px-4 font-semibold">Cadence</th>
                  <th className="py-2.5 px-4 font-semibold">Deadline</th>
                  <th className="py-2.5 px-5 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECE2]">
                {actionTrackerTasks.map((t) => {
                  const owner = getUserByEmail(t.owner_email);
                  const eff = getEffectiveStatus(t);
                  return (
                    <tr
                      key={t.id}
                      onClick={() => onOpenTask(t)}
                      className="hover:bg-[#FCF9F4] transition cursor-pointer"
                    >
                      <td className="py-3 px-5">
                        <p className="font-semibold text-stone-800">{t.title}</p>
                        {t.carried_forward && (
                          <span className="text-[10px] font-medium text-amber-700">
                            Carried forward from previous meeting
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <Avatar user={owner} size="sm" />
                          <span className="text-xs font-medium text-stone-700">
                            {owner?.name || t.owner_email}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-xs capitalize text-stone-600">{t.cadence}</span>
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-600">
                        {formatShortDate(t.due_date)}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <Pill className={getStatusBadgeClasses(eff)}>{eff}</Pill>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
