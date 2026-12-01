import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import RosterList from '@/components/roster/RosterList';
import RosterSetup from '@/components/roster/RosterSetup';
import RosterSettings from '@/components/roster/RosterSettings';
import RosterPeople from '@/components/roster/RosterPeople';
import RosterTable from '@/components/roster/RosterTable';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

const SECTIONS = [
  { key: 'setup', label: 'نموذج الإعداد' },
  { key: 'people', label: 'الأشخاص والرغبات' },
  { key: 'settings', label: 'الإعدادات المتقدمة' },
  { key: 'table', label: 'الجدول والتصدير' },
];

export default function RosterPanel({ onSessionEnd }) {
  const [schedules, setSchedules] = useState([]);
  const [trash, setTrash] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState('');
  const [data, setData] = useState(null);
  const [section, setSection] = useState('setup');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [generating, setGenerating] = useState(false);
  const cancelRef = useRef(false);

  const handle = useCallback(
    (res) => {
      if (res && res.http_status === 401) {
        if (onSessionEnd) onSessionEnd();
        return false;
      }
      if (res && res.error) {
        setError(res.error);
        return false;
      }
      return true;
    },
    [onSessionEnd]
  );

  const loadList = useCallback(async () => {
    setLoading(true);
    const res = await api.roster('list', {});
    if (handle(res) && res.schedules) setSchedules(res.schedules);
    const trashRes = await api.roster('trash', {});
    if (trashRes && trashRes.schedules) setTrash(trashRes.schedules);
    setLoading(false);
  }, [handle]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const open = useCallback(async (id) => {
    setError('');
    setBusy('open');
    const res = await api.roster('get', { schedule_id: id });
    setBusy('');
    if (!res || res.http_status === 401) {
      if (res && onSessionEnd) onSessionEnd();
      return;
    }
    if (res.error || !res.schedule) {
      setError(res.error || 'تعذّر تحميل الجدول.');
      return;
    }
    setData(res);
    setActiveId(id);
  }, [onSessionEnd]);

  const create = async (payload) => {
    setBusy('create');
    setError('');
    const res = await api.roster('create', payload);
    setBusy('');
    if (!handle(res) || !res.schedule_id) return;
    await loadList();
    await open(res.schedule_id);
    setSection('setup');
  };

  const remove = async (id) => {
    setBusy(id);
    await api.roster('delete', { schedule_id: id });
    setBusy('');
    await loadList();
  };

  const restore = async (id) => {
    setBusy(id);
    await api.roster('restore', { schedule_id: id });
    setBusy('');
    await loadList();
  };

  const purge = async (id) => {
    setBusy(id);
    const res = await api.roster('purge', { schedule_id: id });
    setBusy('');
    if (!handle(res)) return;
    await loadList();
  };

  const saveSettings = async (settings) => {
    setBusy('settings');
    setError('');
    const res = await api.roster('saveSettings', { schedule_id: activeId, settings });
    setBusy('');
    if (!handle(res) || !res.settings) return;
    setData((prev) => (prev ? { ...prev, settings: res.settings, coverage: res.coverage } : prev));
    await loadList();
  };

  const savePeople = async (people) => {
    setBusy('people');
    setError('');
    const res = await api.roster('savePeople', { schedule_id: activeId, people });
    setBusy('');
    if (!handle(res)) return;
    await open(activeId);
    setSection('people');
  };

  const generate = async () => {
    setGenerating(true);
    setError('');
    cancelRef.current = false;
    const previous = (data && data.schedule && data.schedule.schedule) || {};
    const locked = (data && data.schedule && data.schedule.locked_cells) || [];
    const res = await api.rosterGenerate({ schedule_id: activeId });
    if (cancelRef.current) {
      setGenerating(false);
      return;
    }
    setGenerating(false);
    if (!handle(res)) return;
    if (locked.length && res.schedule) {
      const merged = JSON.parse(JSON.stringify(res.schedule));
      locked.forEach((key) => {
        const [personId, day] = String(key).split(':');
        if (!merged[personId]) return;
        const value = (previous[personId] || {})[day];
        if (value) merged[personId][day] = value;
        else delete merged[personId][day];
      });
      await api.roster('saveSchedule', {
        schedule_id: activeId,
        schedule: merged,
        locked_cells: locked,
      });
    }
    await open(activeId);
    setSection('table');
    if (res.errors && res.errors.length) {
      setError(`الجدول اتولد وفيه ${res.errors.length} مشكلة مميزة بالأحمر — عدّلها يدويًا.`);
    } else if (res.ai_error) {
      setError('مساعد الذكاء الاصطناعي مش قادر يستقبل الطلب، فالجدول اتولد بالمحرك الداخلي ومفيش مشاكل فيه.');
    }
  };

  const runSetup = async ({ settings, people }) => {
    setBusy('setup');
    setError('');
    const settingsRes = await api.roster('saveSettings', { schedule_id: activeId, settings });
    if (!handle(settingsRes) || !settingsRes.settings) {
      setBusy('');
      return;
    }
    const peopleRes = await api.roster('savePeople', { schedule_id: activeId, people });
    if (!handle(peopleRes)) {
      setBusy('');
      return;
    }
    const required =
      people.filter((person) => String(person.name || '').trim()).length *
      Number(settingsRes.settings.shifts_per_person || 0);
    const have = Object.values(settingsRes.coverage || {}).reduce(
      (sum, row) =>
        sum + Object.values(row || {}).reduce((inner, value) => inner + (Number(value) || 0), 0),
      0
    );
    if (have !== required) await api.roster('suggest', { schedule_id: activeId });
    setBusy('');
    await open(activeId);
    await generate();
  };

  const saveSchedule = async (schedule, locked) => {
    setBusy('schedule');
    setError('');
    const res = await api.roster('saveSchedule', {
      schedule_id: activeId,
      schedule,
      locked_cells: locked,
    });
    setBusy('');
    if (!handle(res)) return;
    setData((prev) =>
      prev
        ? {
            ...prev,
            schedule: {
              ...prev.schedule,
              schedule: res.schedule,
              satisfaction: res.satisfaction,
              overall_satisfaction: res.overall,
              locked_cells: locked,
            },
          }
        : prev
    );
  };

  const changeStatus = async (status) => {
    setBusy('status');
    setError('');
    const res = await api.roster('setStatus', { schedule_id: activeId, status });
    setBusy('');
    if (!handle(res)) return;
    await open(activeId);
    setSection('table');
  };

  const logExport = (format) => api.roster('logExport', { schedule_id: activeId, format });

  if (!activeId) {
    return (
      <RosterList
        schedules={schedules}
        trash={trash}
        loading={loading}
        busy={busy}
        error={error}
        onCreate={create}
        onOpen={open}
        onDelete={remove}
        onRestore={restore}
        onPurge={purge}
      />
    );
  }

  const schedule = data && data.schedule;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-3xl border border-border bg-card p-3 shadow-card">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="rounded-full"
          onClick={() => {
            setActiveId('');
            setData(null);
            setError('');
            loadList();
          }}
        >
          <ArrowRight className="me-1.5 h-3.5 w-3.5" />
          كل الجداول
        </Button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-heading text-sm font-extrabold text-primary">
            {schedule ? `نوبتجيات ${schedule.department || 'القسم'} — ${schedule.month}/${schedule.year}` : '…'}
          </p>
          <p className="text-[10px] font-bold text-muted-foreground">
            {schedule ? `جروب ${schedule.group}` : ''}
            {schedule ? ` · ${schedule.status === 'approved' ? 'معتمد ومقفول' : 'مسودة'}` : ''}
          </p>
        </div>
        {busy === 'open' ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
      </div>

      <nav className="flex items-center gap-1 overflow-x-auto">
        {SECTIONS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setSection(item.key)}
            className={cn(
              'shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition',
              section === item.key
                ? 'bg-primary text-primary-foreground'
                : 'bg-card text-muted-foreground hover:bg-secondary'
            )}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {error ? (
        <p className="rounded-2xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
          {error}
        </p>
      ) : null}

      {!data ? (
        <div className="h-40 animate-pulse rounded-3xl bg-muted" />
      ) : section === 'setup' ? (
        <RosterSetup
          schedule={data.schedule}
          settings={data.settings}
          people={data.people}
          busy={busy === 'setup'}
          onSubmit={runSetup}
        />
      ) : section === 'settings' ? (
        <RosterSettings
          schedule={data.schedule}
          settings={data.settings}
          peopleCount={data.people.length}
          busy={busy === 'settings'}
          onSave={saveSettings}
        />
      ) : section === 'people' ? (
        <RosterPeople
          scheduleId={activeId}
          people={data.people}
          settings={data.settings}
          calendar={data.calendar}
          busy={busy === 'people'}
          onSave={savePeople}
        />
      ) : (
        <RosterTable
          schedule={data.schedule}
          people={data.people}
          settings={data.settings}
          calendar={data.calendar}
          coverage={data.coverage}
          feasibility={data.feasibility}
          generating={generating}
          busy={busy}
          onGenerate={generate}
          onCancelGenerate={() => {
            cancelRef.current = true;
          }}
          onSave={saveSchedule}
          onStatus={changeStatus}
          onLogExport={logExport}
          onGoSettings={() => setSection('settings')}
          onGoPeople={() => setSection('people')}
        />
      )}
    </div>
  );
}