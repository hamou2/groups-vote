import React, { useEffect, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import ParticipantRow from '@/components/vote/ParticipantRow';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { downloadCsv } from '@/lib/download';
import { formatDateTime, monthYearLabel } from '@/lib/format';
import { statusLabel } from '@/lib/pollStatus';

export default function AdminResults({ polls }) {
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!selectedId && polls.length) setSelectedId(polls[0].id);
  }, [polls, selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    setLoading(true);
    (async () => {
      const data = await api.adminData('pollDetail', { poll_id: selectedId });
      if (active) {
        setDetail((data && data.poll) || null);
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedId]);

  const exportPoll = async (pollId) => {
    setExporting(true);
    try {
      const data = await api.adminData('export', { poll_id: pollId });
      if (data && data.csv) downloadCsv(data.filename, data.csv);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-heading text-base font-extrabold text-primary">
            النتائج وسجل التصويتات
          </h2>
          <p className="text-[11px] text-muted-foreground">
            كل تصويت محفوظ بتاريخه وترتيب حاجزيه، وتقدر تصدّره CSV.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={selectedId}
            onChange={(event) => setSelectedId(event.target.value)}
            className="h-9 max-w-[16rem] rounded-full border border-input bg-background px-3 text-xs font-semibold"
          >
            {polls.map((poll) => (
              <option key={poll.id} value={poll.id}>
                {poll.title} — {poll.total_reserved}/{poll.total_capacity}
              </option>
            ))}
          </select>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-full"
            disabled={!selectedId || exporting}
            onClick={() => exportPoll(selectedId)}
          >
            {exporting ? (
              <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="me-1.5 h-3.5 w-3.5" />
            )}
            تصدير
          </Button>
        </div>
      </div>

      {!polls.length ? (
        <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
          <p className="text-xs text-muted-foreground">مفيش تصويتات لسه.</p>
        </div>
      ) : loading && !detail ? (
        <div className="h-32 animate-pulse rounded-3xl bg-muted" />
      ) : detail ? (
        <>
          <div className="rounded-3xl border border-border bg-card p-4 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-extrabold text-primary">{detail.title}</p>
              <span className="rounded-full bg-secondary px-2.5 py-1 text-[10px] font-bold text-secondary-foreground">
                {statusLabel(detail.status)}
              </span>
            </div>
            <p className="mt-1 text-[11px] font-semibold text-muted-foreground">
              {monthYearLabel(detail.month, detail.year)} · {detail.total_reserved} /{' '}
              {detail.total_capacity} مقعد
            </p>
            <p className="mt-1 text-[10px] text-muted-foreground">
              {formatDateTime(detail.start_at, detail.timezone)} ←{' '}
              {formatDateTime(detail.end_at, detail.timezone)}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {detail.departments.map((department) => (
              <div
                key={department.id}
                className="rounded-3xl border border-border bg-card p-4 shadow-card"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-heading text-sm font-extrabold text-primary">
                    {department.icon ? <span className="me-1">{department.icon}</span> : null}
                    {department.name}
                  </p>
                  <span className="text-[11px] font-bold text-accent">
                    {department.reserved_count} / {department.capacity}
                  </span>
                </div>
                <ul className="mt-2 space-y-0.5">
                  {department.reservations.length ? (
                    department.reservations.map((reservation) => (
                      <ParticipantRow
                        key={reservation.id}
                        reservation={reservation}
                        timezone={detail.timezone}
                      />
                    ))
                  ) : (
                    <li className="rounded-xl bg-muted/60 px-3 py-2 text-center text-[11px] text-muted-foreground">
                      مفيش حجوزات.
                    </li>
                  )}
                </ul>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">تعذّر تحميل النتائج.</p>
      )}
    </div>
  );
}