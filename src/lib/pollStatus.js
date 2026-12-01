export const POLL_STATUS = {
  draft: { label: 'مسودة', hint: 'غير منشور للزوار' },
  scheduled: { label: 'لم يبدأ بعد', hint: 'التصويت لم يبدأ بعد.' },
  active: { label: 'التصويت مفتوح الآن', hint: 'اختار قسمك بسرعة قبل اكتمال العدد.' },
  completed: { label: 'تم الانتهاء من التصويت', hint: 'جميع الأقسام اكتملت.' },
  closed: { label: 'انتهى وقت التصويت', hint: 'التصويت مغلق حاليًا.' },
};

export const STATUS_CLASSES = {
  draft: 'bg-muted text-muted-foreground',
  scheduled: 'bg-warning/15 text-warning',
  active: 'bg-success/15 text-success',
  completed: 'bg-primary/10 text-primary',
  closed: 'bg-muted text-muted-foreground',
};

export function statusLabel(status) {
  return (POLL_STATUS[status] && POLL_STATUS[status].label) || '—';
}