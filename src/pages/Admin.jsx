import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CalendarCog,
  CalendarRange,
  ClipboardCheck,
  History,
  KeyRound,
  LayoutDashboard,
  Loader2,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import BrandMark from '@/components/BrandMark';
import AdminLoginForm from '@/components/admin/AdminLoginForm';
import AdminOverview from '@/components/admin/AdminOverview';
import AdminLoginLog from '@/components/admin/AdminLoginLog';
import AdminPasswordCard from '@/components/admin/AdminPasswordCard';
import AdminPasswordRequests from '@/components/admin/AdminPasswordRequests';
import AdminParticipants from '@/components/admin/AdminParticipants';
import AdminPolls from '@/components/admin/AdminPolls';
import AdminResults from '@/components/admin/AdminResults';
import AdminTrash from '@/components/admin/AdminTrash';
import RosterPanel from '@/components/admin/RosterPanel';
import ThemeToggle from '@/components/ThemeToggle';
import PollEditor from '@/components/admin/PollEditor';
import { Button } from '@/components/ui/button';
import { api, getAdminToken, setAdminToken } from '@/lib/api';
import { downloadCsv } from '@/lib/download';
import { groupLabel } from '@/lib/groups';
import { cn } from '@/lib/utils';

const BASE_TABS = [
  { key: 'overview', label: 'نظرة عامة', icon: LayoutDashboard },
  { key: 'polls', label: 'التصويتات', icon: CalendarCog },
  { key: 'participants', label: 'المشاركون', icon: Users },
  { key: 'roster', label: 'النوبتجيات', icon: CalendarRange },
  { key: 'trash', label: 'سلة المحذوفات', icon: Trash2 },
  { key: 'results', label: 'النتائج والسجل', icon: BarChart3 },
];

const OWNER_GROUP = '3B';

// مسؤول 3B هو اللي بيوافق على تغيير كلمة السر، فمكان تاب التغيير عنده تاب الطلبات.
function tabsFor(group) {
  const passwordTab =
    group === OWNER_GROUP
      ? { key: 'passwordRequests', label: 'طلبات بيانات الدخول', icon: ClipboardCheck }
      : { key: 'security', label: 'بيانات الدخول', icon: KeyRound };
  return [
    BASE_TABS[0],
    passwordTab,
    ...BASE_TABS.slice(1),
    { key: 'loginLog', label: 'سجل الدخول', icon: History },
  ];
}

export default function Admin() {
  const [admin, setAdmin] = useState(null);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState('overview');
  const [polls, setPolls] = useState([]);
  const [pollsLoading, setPollsLoading] = useState(false);
  const [editing, setEditing] = useState(null);
  const [editorLoading, setEditorLoading] = useState(false);
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [registrationBusy, setRegistrationBusy] = useState(false);
  const [codeBusy, setCodeBusy] = useState(false);

  const endSession = useCallback(() => {
    setAdminToken('');
    setAdmin(null);
  }, []);

  const loadPolls = useCallback(async () => {
    setPollsLoading(true);
    const data = await api.adminPolls('list', {});
    if (data && data.polls) setPolls(data.polls);
    else if (data && data.http_status === 401) endSession();
    setPollsLoading(false);
  }, [endSession]);

  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true);
    const data = await api.adminData('dashboard', {});
    if (data && !data.error) setDashboard(data);
    else if (data && data.http_status === 401) endSession();
    setDashboardLoading(false);
  }, [endSession]);

  useEffect(() => {
    (async () => {
      if (!getAdminToken()) {
        setChecking(false);
        return;
      }
      try {
        const data = await api.adminAuth('me', {});
        if (data && data.admin) {
          setAdmin(data.admin);
        } else if (data && data.admin === null) {
          setAdminToken('');
        }
      } catch (error) {
        setAdminToken('');
      } finally {
        setChecking(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!admin) return;
    loadPolls();
    loadDashboard();
  }, [admin, loadPolls, loadDashboard]);

  const openEditor = async (pollId) => {
    setEditorLoading(true);
    setTab('polls');
    const data = await api.adminPolls('get', { poll_id: pollId });
    setEditorLoading(false);
    if (data && data.poll) setEditing(data.poll);
  };

  const duplicatePoll = async (pollId) => {
    setBusyId(pollId);
    await api.adminPolls('duplicate', { poll_id: pollId });
    setBusyId('');
    await loadPolls();
  };

  const toggleStatus = async (poll) => {
    setBusyId(poll.id);
    const nextStatus =
      poll.stored_status === 'draft'
        ? 'scheduled'
        : poll.stored_status === 'scheduled'
          ? 'closed'
          : 'scheduled';
    await api.adminPolls('setStatus', { poll_id: poll.id, status: nextStatus });
    setBusyId('');
    await loadPolls();
    await loadDashboard();
  };

  const deletePoll = async (pollId) => {
    setBusyId(pollId);
    await api.adminPolls('delete', { poll_id: pollId });
    setBusyId('');
    await loadPolls();
    await loadDashboard();
  };

  const exportPoll = async (pollId) => {
    const data = await api.adminData('export', { poll_id: pollId });
    if (data && data.csv) downloadCsv(data.filename, data.csv);
  };

  const setRegistration = async (open) => {
    setRegistrationBusy(true);
    const data = await api.adminData('setRegistration', { open });
    setRegistrationBusy(false);
    if (data && data.http_status === 401) endSession();
    else await loadDashboard();
  };

  const changeGroupCode = async (regenerate) => {
    setCodeBusy(true);
    const data = await api.adminData('groupCode', { regenerate });
    setCodeBusy(false);
    if (data && data.http_status === 401) endSession();
    else await loadDashboard();
  };

  const logout = async () => {    await api.adminAuth('logout', {});
    endSession();
    setTab('overview');
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (!admin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
        <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-5 shadow-soft">
          <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-primary text-primary-foreground">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="font-heading text-lg font-extrabold text-primary">تسجيل دخول المسؤول</h1>
          <p className="mt-1 text-[11px] text-muted-foreground">
            الدخول مخصص لإدارة Groups vote فقط.
          </p>
          <div className="mt-4">
            <AdminLoginForm
              onSuccess={(data) => {
                setAdminToken(data.token);
                setAdmin({ username: data.username, group: data.group || '' });
                setTab('overview');
              }}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            className="mt-3 w-full rounded-full text-xs text-muted-foreground"
            onClick={() => {
              window.location.href = '/';
            }}
          >
            الرجوع للموقع
          </Button>
        </div>
      </div>
    );
  }

  const tabs = tabsFor(admin.group);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
          <BrandMark className="h-9 w-9 rounded-2xl" />
          <div className="min-w-0">
            <p className="truncate font-heading text-sm font-extrabold text-primary">
              لوحة تحكم Groups vote
            </p>
            <p className="text-[10px] text-muted-foreground">
              {admin.group ? `مسؤول ${groupLabel(admin.group)}` : 'تصويتات أقسام الامتياز'}
            </p>
          </div>
          <div className="ms-auto flex items-center gap-1.5">
            <ThemeToggle />
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="rounded-full text-xs"
              onClick={logout}
            >
              تسجيل الخروج
            </Button>
          </div>
        </div>

        <nav className="mx-auto flex max-w-6xl items-center gap-1 overflow-x-auto px-3 pb-2">
          {tabs.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setTab(item.key);
                  setEditing(null);
                }}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition',
                  tab === item.key
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-secondary'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5">
        {tab === 'overview' ? (
          <AdminOverview
            data={dashboard}
            loading={dashboardLoading}
            onCreatePoll={() => {
              setEditing(null);
              setTab('polls');
              setEditing({ isNew: true });
            }}
            onOpenPolls={() => setTab('polls')}
            onToggleRegistration={setRegistration}
            registrationBusy={registrationBusy}
            onChangeCode={changeGroupCode}
            codeBusy={codeBusy}
          />
        ) : null}

        {tab === 'polls' ? (
          editorLoading ? (
            <div className="h-40 animate-pulse rounded-3xl bg-muted" />
          ) : editing ? (
            <PollEditor
              initial={editing.isNew ? null : editing}
              onCancel={() => setEditing(null)}
              onSaved={async () => {
                setEditing(null);
                await loadPolls();
                await loadDashboard();
              }}
            />
          ) : (
            <AdminPolls
              polls={polls}
              loading={pollsLoading}
              busyId={busyId}
              onCreate={() => setEditing({ isNew: true })}
              onEdit={openEditor}
              onDuplicate={duplicatePoll}
              onToggleStatus={toggleStatus}
              onExport={exportPoll}
              onDelete={deletePoll}
              onSeatChanged={async () => {
                await loadPolls();
                await loadDashboard();
              }}
            />
          )
        ) : null}

        {tab === 'security' ? <AdminPasswordCard /> : null}

        {tab === 'passwordRequests' ? <AdminPasswordRequests /> : null}

        {tab === 'loginLog' ? <AdminLoginLog /> : null}

        {tab === 'participants' ? <AdminParticipants /> : null}

        {tab === 'roster' ? <RosterPanel admin={admin} onSessionEnd={endSession} /> : null}

        {tab === 'trash' ? <AdminTrash /> : null}

        {tab === 'results' ? <AdminResults polls={polls} /> : null}
      </main>
    </div>
  );
}