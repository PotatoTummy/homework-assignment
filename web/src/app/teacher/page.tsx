'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, Plus, Users, ArrowRight } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/AuthProvider';
import { CardGridSkeleton, EmptyState, ErrorState } from '@/components/StateFeedback';
import { ProgressBar } from '@/components/ProgressBar';
import { Pagination } from '@/components/Pagination';
import type { HomeworkSummary, PageResponse } from '@/lib/types';

const HOMEWORK_LIST_QUERY = `
  query HomeworkList($page: Int!, $pageSize: Int!) {
    homeworkList(page: $page, pageSize: $pageSize) {
      items {
        id
        title
        classId
        className
        teacherName
        dueAt
        createdAt
        totalQuestions
        totalStudents
        completedStudents
        completionPercent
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

const PAGE_SIZE = 6;

function TeacherHomeworkContent() {
  const { user, gql } = useAuth();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PageResponse<HomeworkSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHomework = useCallback(async (targetPage: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await gql<{ homeworkList: PageResponse<HomeworkSummary> }>(
        HOMEWORK_LIST_QUERY,
        { page: targetPage, pageSize: PAGE_SIZE },
      );
      setData(res.homeworkList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load homework list');
    } finally {
      setLoading(false);
    }
  }, [gql]);

  useEffect(() => {
    loadHomework(page);
  }, [page, loadHomework]);

  const isTeacher = user?.role === 'teacher';

  return (
    <div>
      <div className="mb-6 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isTeacher ? 'My Homework Assignments' : 'Institute Homework Overview'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isTeacher
              ? 'Track class completion and review student scores.'
              : 'Read-only view of all homework across your institute.'}
          </p>
        </div>
        {isTeacher && (
          <Link
            href="/teacher/new"
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <Plus className="h-4 w-4" />
            Create homework
          </Link>
        )}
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
          title="No homework assigned yet"
          description={
            isTeacher
              ? 'Create your first homework set to start tracking student completion.'
              : 'No teachers in your institute have assigned homework yet.'
          }
          action={
            isTeacher ? (
              <Link
                href="/teacher/new"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                Create homework
              </Link>
            ) : undefined
          }
        />
      )}

      {data && data.items.length > 0 && (
        <div
          aria-busy={loading}
          className={`transition-opacity duration-200 ${loading ? 'pointer-events-none opacity-60' : 'opacity-100'}`}
        >
          <div className="grid gap-4 md:grid-cols-2">
            {data.items.map((hw) => {
              const isPastDue = new Date(hw.dueAt).getTime() < Date.now();
              return (
                <article
                  key={hw.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900">{hw.title}</h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {hw.className}
                          {!isTeacher ? ` • ${hw.teacherName}` : ''}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          isPastDue
                            ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                            : 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
                        }`}
                      >
                        {hw.totalQuestions} questions
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        Due {new Date(hw.dueAt).toLocaleDateString()}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        {hw.completedStudents} / {hw.totalStudents} students finished
                      </span>
                    </div>

                    <div className="mt-4">
                      <ProgressBar
                        percent={hw.completionPercent}
                        label="Class completion"
                      />
                    </div>
                  </div>

                  <div className="mt-5 flex justify-end border-t border-slate-100 pt-3">
                    <Link
                      href={`/teacher/${hw.id}`}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-800"
                    >
                      View results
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

export default function TeacherPage() {
  return (
    <AppShell allowedRoles={['teacher', 'admin']}>
      <TeacherHomeworkContent />
    </AppShell>
  );
}
