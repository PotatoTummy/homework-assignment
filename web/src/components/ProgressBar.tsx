import React from 'react';

export function ProgressBar({
  percent,
  label,
}: {
  percent: number;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const color =
    clamped === 100 ? 'bg-emerald-600' : clamped >= 50 ? 'bg-indigo-600' : 'bg-amber-500';

  return (
    <div className="w-full">
      <div className="mb-1 flex items-center justify-between text-xs text-slate-600">
        <span>{label ?? 'Completion'}</span>
        <span className="font-semibold text-slate-900">{clamped}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={label ?? 'Completion progress'}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${color}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
