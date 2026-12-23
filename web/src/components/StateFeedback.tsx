'use client';

import React from 'react';
import { AlertCircle, Inbox, Loader2 } from 'lucide-react';

export function AppShellSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading application"
      className="min-h-screen bg-slate-50"
    >
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6 animate-pulse">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-slate-200" />
            <div className="space-y-1.5">
              <div className="h-3.5 w-28 rounded bg-slate-200" />
              <div className="h-2.5 w-24 rounded bg-slate-100" />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden space-y-1.5 sm:block">
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="ml-auto h-2.5 w-14 rounded bg-slate-100" />
            </div>
            <div className="h-8 w-20 rounded-lg bg-slate-200" />
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-6 animate-pulse space-y-2">
          <div className="h-7 w-64 rounded bg-slate-200" />
          <div className="h-4 w-80 max-w-full rounded bg-slate-100" />
        </div>
        <CardGridSkeleton count={4} />
      </main>
      <span className="sr-only">Checking your session...</span>
    </div>
  );
}

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-slate-600"
    >
      <Loader2 className="mb-3 h-6 w-6 animate-spin text-indigo-600" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function CardGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div role="status" aria-live="polite" aria-label="Loading homework cards">
      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="animate-pulse rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 space-y-2">
                <div className="h-4 w-2/3 rounded bg-slate-200" />
                <div className="h-3 w-1/3 rounded bg-slate-100" />
              </div>
              <div className="h-5 w-20 rounded-full bg-slate-200" />
            </div>

            <div className="mt-5 flex gap-4">
              <div className="h-3 w-28 rounded bg-slate-100" />
              <div className="h-3 w-32 rounded bg-slate-100" />
            </div>

            <div className="mt-5 space-y-2">
              <div className="flex justify-between">
                <div className="h-3 w-24 rounded bg-slate-100" />
                <div className="h-3 w-8 rounded bg-slate-200" />
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-200" />
            </div>

            <div className="mt-5 flex justify-end border-t border-slate-100 pt-3">
              <div className="h-4 w-24 rounded bg-slate-200" />
            </div>
          </div>
        ))}
      </div>
      <span className="sr-only">Loading...</span>
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading results"
      className="mt-4 space-y-6 animate-pulse"
    >
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-2.5">
            <div className="h-7 w-64 rounded bg-slate-200" />
            <div className="h-4 w-80 max-w-full rounded bg-slate-100" />
          </div>
          <div className="h-9 w-28 rounded-lg bg-slate-200" />
        </div>
        <div className="mt-5 max-w-md space-y-2">
          <div className="flex justify-between">
            <div className="h-3 w-40 rounded bg-slate-100" />
            <div className="h-3 w-8 rounded bg-slate-200" />
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-200" />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div className="grid grid-cols-5 gap-4">
            <div className="h-3 w-16 rounded bg-slate-200" />
            <div className="h-3 w-16 rounded bg-slate-200" />
            <div className="h-3 w-12 rounded bg-slate-200" />
            <div className="h-3 w-10 rounded bg-slate-200" />
            <div className="h-3 w-12 rounded bg-slate-200" />
          </div>
        </div>
        <div className="divide-y divide-slate-200">
          {Array.from({ length: rows }).map((_, idx) => (
            <div key={idx} className="grid grid-cols-5 items-center gap-4 px-5 py-4">
              <div className="space-y-1.5">
                <div className="h-3.5 w-28 rounded bg-slate-200" />
                <div className="h-2.5 w-36 rounded bg-slate-100" />
              </div>
              <div className="h-3.5 w-12 rounded bg-slate-200" />
              <div className="h-3.5 w-8 rounded bg-slate-200" />
              <div className="h-3.5 w-10 rounded bg-slate-200" />
              <div className="h-5 w-20 rounded-full bg-slate-200" />
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Loading...</span>
    </div>
  );
}

export function FormSkeleton({ questionRows = 5 }: { questionRows?: number }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading form"
      className="animate-pulse space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <div className="h-4 w-28 rounded bg-slate-200" />
          <div className="h-10 w-full rounded-lg bg-slate-100" />
        </div>
        <div className="space-y-2">
          <div className="h-4 w-16 rounded bg-slate-200" />
          <div className="h-10 w-full rounded-lg bg-slate-100" />
        </div>
        <div className="space-y-2">
          <div className="h-4 w-28 rounded bg-slate-200" />
          <div className="h-10 w-full rounded-lg bg-slate-100" />
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex justify-between">
          <div className="h-4 w-32 rounded bg-slate-200" />
          <div className="h-5 w-20 rounded-full bg-slate-100" />
        </div>
        <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
          {Array.from({ length: questionRows }).map((_, idx) => (
            <div key={idx} className="flex items-start gap-3 p-3.5">
              <div className="mt-1 h-4 w-4 rounded bg-slate-200" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-14 rounded bg-slate-100" />
                <div className="h-4 w-3/4 rounded bg-slate-200" />
                <div className="h-3 w-1/2 rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Loading...</span>
    </div>
  );
}

export function QuestionRunnerSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading homework questions"
      className="mt-4 animate-pulse space-y-5"
    >
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="h-7 w-56 rounded bg-slate-200" />
            <div className="h-4 w-48 rounded bg-slate-100" />
          </div>
          <div className="h-6 w-24 rounded-full bg-slate-200" />
        </div>
        <div className="mt-5 h-2.5 w-full rounded-full bg-slate-200" />
      </div>

      <div className="flex gap-2">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="h-9 w-11 rounded-lg bg-slate-200" />
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="h-4 w-28 rounded bg-slate-100" />
        <div className="mt-3 h-6 w-3/4 rounded bg-slate-200" />
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-12 rounded-lg border border-slate-200 bg-slate-50" />
          ))}
        </div>
        <div className="mt-6 flex justify-between border-t border-slate-100 pt-4">
          <div className="h-9 w-24 rounded-lg bg-slate-100" />
          <div className="h-9 w-32 rounded-lg bg-slate-200" />
        </div>
      </div>
      <span className="sr-only">Loading...</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
      <Inbox className="mb-3 h-8 w-8 text-slate-400" />
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-500">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 p-5 text-red-900 sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        <div>
          <p className="text-sm font-semibold">Something went wrong</p>
          <p className="mt-0.5 text-sm text-red-800">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-lg border border-red-300 bg-white px-3.5 py-2 text-sm font-medium text-red-700 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
        >
          Try again
        </button>
      )}
    </div>
  );
}
