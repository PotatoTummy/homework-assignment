import React from 'react';
import type { HomeworkStatus } from '@/lib/types';

const STATUS_STYLES: Record<HomeworkStatus, { label: string; className: string }> = {
  NOT_STARTED: {
    label: 'Not started',
    className: 'bg-slate-100 text-slate-700 ring-slate-300/70',
  },
  DONE: {
    label: 'Done',
    className: 'bg-emerald-50 text-emerald-700 ring-emerald-300/80',
  },
  OVERDUE: {
    label: 'Overdue',
    className: 'bg-red-50 text-red-700 ring-red-300/80',
  },
};

export function StatusBadge({ status }: { status: HomeworkStatus }) {
  const meta = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}
