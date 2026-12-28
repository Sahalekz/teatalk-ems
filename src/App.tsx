import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CalendarDays,
  CheckSquare,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react';
import {
  Cadence,
  DatabaseState,
  NavTab,
  TaskItem,
  UserProfile,
} from './types';
import { getISOWeekKey, getMonthKey } from './lib/constants';
import { fetchDatabaseState, getCurrentUser, signOutUser } from './lib/store';
import { Avatar } from './components/ui';
import { LoginView } from './components/LoginView';
import { DashboardView } from './components/DashboardView';
import { TasksView } from './components/TasksView';
import { MeetingsView } from './components/MeetingsView';
import { EvaluationsView } from './components/EvaluationsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'tasks', label: 'Tasks & Tracker', icon: CheckSquare },
  { id: 'meetings', label: 'Meetings', icon: CalendarDays },
  { id: 'evaluations', label: 'Evaluations', icon: Award },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'settings', label: 'Team & Access', icon: Users },
];

export function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [db, setDb] = useState<DatabaseState>({
    tasks: [],
    meetings: [],
    reports: [],
    evaluations: [],
    audit_logs: [],
  });
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [cadence, setCadence] = useState<Cadence>('weekly');
  const [periodKey, setPeriodKey] = useState<string>(() => getISOWeekKey(new Date()));

  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [defaultMeetingId, setDefaultMeetingId] = useState<string | null>(null);

  const refreshData = useCallback(async () => {
    const data = await fetchDatabaseState();
    setDb(data);
  }, []);

  useEffect(() => {
    (async () => {
      const current = await getCurrentUser();
      setUser(current);
      setAuthChecked(true);
    })();
  }, []);

  useEffect(() => {
    if (user) {
      refreshData();
    }
  }, [user, refreshData]);

  const handleCadenceChange = (next: Cadence) => {
    setCadence(next);
    setPeriodKey(next === 'weekly' ? getISOWeekKey(new Date()) : getMonthKey(new Date()));
  };

  const handleJumpCurrent = () => {
    setPeriodKey(cadence === 'weekly' ? getISOWeekKey(new Date()) : getMonthKey(new Date()));
  };

  const handleSignOut = async () => {
    await signOutUser();
    setUser(null);
    setActiveTab('dashboard');
  };

  const handleOpenTask = (t: TaskItem) => {
    setSelectedTask(t);
    setActiveTab('tasks');
  };

  const handleAddTaskFromMeeting = (meetingId: string) => {
    if (user?.role !== 'director') return;
    setDefaultMeetingId(meetingId);
    setActiveTab('tasks');
  };

  const handleEvaluateFromMeeting = (c: Cadence, key: string) => {
    setCadence(c);
    setPeriodKey(key);
    setActiveTab('evaluations');
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF7F2]">
        <img src="/teatalk-logo.png" alt="Teatalk" className="w-16 h-16 object-contain animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return <LoginView onAuthenticated={setUser} />;
  }

  const overdueBadgeCount = db.tasks.filter((t) => {
    if (
      user.role !== 'director' &&
      t.owner_email.toLowerCase() !== user.email.toLowerCase()
    ) {
      return false;
    }
    return t.status !== 'Achieved' && t.due_date < new Date().toISOString().slice(0, 10);
  }).length;

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className="px-5 py-4 flex items-center justify-between border-b border-[#EFE8DE]">
        <div className="flex items-center gap-2.5">
          <img
            src="/teatalk-logo.png"
            alt="Teatalk"
            className="w-11 h-11 object-contain select-none"
          />
          <div>
            <p className="font-display font-extrabold text-base tracking-tight text-[#3D0603] leading-none">
              teatalk
            </p>
            <p className="text-[10px] font-semibold text-[#C47B0A] uppercase tracking-wider mt-0.5">
              Management
            </p>
          </div>
        </div>
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1 rounded-lg text-stone-400 hover:bg-stone-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Nav Links */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                active
                  ? 'bg-[#3D0603] text-[#F9B128] shadow-xs'
                  : 'text-[#543A34] hover:bg-[#F5EFE6] hover:text-[#3D0603]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4" />
                {item.label}
              </span>
              {item.id === 'tasks' && overdueBadgeCount > 0 && (
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                    active ? 'bg-[#F9B128] text-[#3D0603]' : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {overdueBadgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* User Card */}
      <div className="p-3 border-t border-[#EFE8DE]">
        <div className="flex items-center gap-2.5 p-2 rounded-xl bg-[#FCF9F4] border border-[#F0E8DC]">
          <Avatar user={user} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#24120F] truncate">{user.name}</p>
            <p className="text-[10px] text-[#7D6660] truncate">{user.title}</p>
          </div>
          <button
            onClick={handleSignOut}
            title="Sign out"
            className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF7F2] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-[#EAE2D8] z-30 no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-stone-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] bg-white h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 print-main">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-[#EAE2D8] px-4 py-2.5 flex items-center justify-between no-print">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="p-1.5 rounded-lg text-[#3D0603] hover:bg-[#F5EFE6]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <img src="/teatalk-logo.png" alt="Teatalk" className="w-8 h-8 object-contain" />
            <span className="font-display font-extrabold text-base text-[#3D0603]">teatalk</span>
          </div>
          <Avatar user={user} size="sm" />
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              currentUser={user}
              cadence={cadence}
              periodKey={periodKey}
              onCadenceChange={handleCadenceChange}
              onPeriodKeyChange={setPeriodKey}
              onJumpCurrent={handleJumpCurrent}
              tasks={db.tasks}
              reports={db.reports}
              evaluations={db.evaluations}
              onNavigate={setActiveTab}
              onOpenTask={handleOpenTask}
            />
          )}

          {activeTab === 'tasks' && (
            <TasksView
              currentUser={user}
              cadence={cadence}
              periodKey={periodKey}
              tasks={db.tasks}
              meetings={db.meetings}
              onRefresh={refreshData}
              externalSelectedTask={selectedTask}
              onClearExternalTask={() => setSelectedTask(null)}
              defaultMeetingId={defaultMeetingId}
              onClearDefaultMeeting={() => setDefaultMeetingId(null)}
            />
          )}

          {activeTab === 'meetings' && (
            <MeetingsView
              currentUser={user}
              meetings={db.meetings}
              tasks={db.tasks}
              onRefresh={refreshData}
              onAddTaskFromMeeting={handleAddTaskFromMeeting}
              onEvaluateFromMeeting={handleEvaluateFromMeeting}
              onOpenTask={handleOpenTask}
            />
          )}

          {activeTab === 'evaluations' && (
            <EvaluationsView
              currentUser={user}
              cadence={cadence}
              periodKey={periodKey}
              onCadenceChange={handleCadenceChange}
              onPeriodKeyChange={setPeriodKey}
              onJumpCurrent={handleJumpCurrent}
              tasks={db.tasks}
              reports={db.reports}
              evaluations={db.evaluations}
              onRefresh={refreshData}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              currentUser={user}
              cadence={cadence}
              periodKey={periodKey}
              onCadenceChange={handleCadenceChange}
              onPeriodKeyChange={setPeriodKey}
              onJumpCurrent={handleJumpCurrent}
              reports={db.reports}
              onRefresh={refreshData}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView currentUser={user} auditLogs={db.audit_logs} />
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
