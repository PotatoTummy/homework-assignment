'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Calendar, CheckCircle2 } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/AuthProvider';
import { CardGridSkeleton, EmptyState, ErrorState } from '@/components/StateFeedback';
import { StatusBadge } from '@/components/StatusBadge';
import { ProgressBar } from '@/components/ProgressBar';
import { Pagination } from '@/components/Pagination';
import type { PageResponse, StudentHomeworkItem } from '@/lib/types';

const MY_HOMEWORK_QUERY = `
  query MyHomework($page: Int!, $pageSize: Int!) {
    myHomework(page: $page, pageSize: $pageSize) {
      items {
        id
        title
        className
        dueAt
        createdAt
        totalQuestions
        answeredCount
        correctCount
        scorePercent
        status
      }
      totalCount
      page
      pageSize
      totalPages
      hasNextPage
      hasPreviousPage
    }
  }
`;

function StudentHomeworkContent() {
  const { gql } = useAuth();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PageResponse<StudentHomeworkItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHomework = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      setError(null);
      try {
        const res = await gql<{ myHomework: PageResponse<StudentHomeworkItem> }>(
          MY_HOMEWORK_QUERY,
          { page: targetPage, pageSize: 6 },
        );
        setData(res.myHomework);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load your homework');
      } finally {
        setLoading(false);
      }
    },
    [gql],
  );

  useEffect(() => {
    loadHomework(page);
  }, [page, loadHomework]);

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">My Homework</h1>
        <p className="mt-1 text-sm text-slate-600">
          Newest assignments appear first. Each question can only be answered once.
        </p>
      </div>

      {loading && !data && <CardGridSkeleton count={4} />}

      {error && !data && (
        <ErrorState message={error} onRetry={() => loadHomework(page)} />
      )}

      {error && data && (
        <div className="mb-4">
          <ErrorState message={error} onRetry={() => loadHomework(page)} />
        </div>
      )}

      {!loading && !error && data && data.items.length === 0 && (
        <EmptyState
          title="All caught up!"
          description="You do not have any homework assigned right now."
        />
      )}

      {data && data.items.length > 0 && (
        <div
          aria-busy={loading}
          className={`transition-opacity duration-200 ${loading ? 'pointer-events-none opacity-60' : 'opacity-100'}`}
        >
          <div className="grid gap-4 md:grid-cols-2">
            {data.items.map((hw) => {
              const progressPercent =
                hw.totalQuestions > 0
                  ? Math.round((hw.answeredCount / hw.totalQuestions) * 100)
                  : 0;

              return (
                <article
                  key={hw.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900">{hw.title}</h2>
                        <p className="mt-0.5 text-xs text-slate-500">{hw.className}</p>
                      </div>
                      <StatusBadge status={hw.status} />
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        Due {new Date(hw.dueAt).toLocaleDateString()}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5 text-slate-400" />
                        {hw.answeredCount} / {hw.totalQuestions} answered
                      </span>
                      {hw.answeredCount > 0 && (
                        <span className="font-medium text-slate-900">
                          Score: {hw.scorePercent}%
                        </span>
                      )}
                    </div>

                    <div className="mt-4">
                      <ProgressBar percent={progressPercent} label="Progress" />
                    </div>
                  </div>

                  <div className="mt-5 flex justify-end border-t border-slate-100 pt-3">
                    <Link
                      href={`/student/${hw.id}`}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-800"
                    >
                      {hw.status === 'DONE' ? 'Review answers' : hw.answeredCount > 0 ? 'Continue' : 'Start homework'}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>

          <Pagination
            page={data.page}
            totalPages={data.totalPages}
            totalCount={data.totalCount}
            pageSize={data.pageSize}
            hasNextPage={data.hasNextPage}
            hasPreviousPage={data.hasPreviousPage}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}

export default function StudentPage() {
  return (
    <AppShell allowedRoles={['student']}>
      <StudentHomeworkContent />
    </AppShell>
  );
}
