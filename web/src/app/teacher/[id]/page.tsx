'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Download, Loader2 } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/AuthProvider';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/StateFeedback';
import { ProgressBar } from '@/components/ProgressBar';
import { StatusBadge } from '@/components/StatusBadge';
import { Pagination } from '@/components/Pagination';
import { API_URL } from '@/lib/env';
import type { HomeworkResultsPage } from '@/lib/types';

const HOMEWORK_RESULTS_QUERY = `
  query HomeworkResults($homeworkId: ID!, $page: Int!, $pageSize: Int!) {
    homeworkResults(homeworkId: $homeworkId, page: $page, pageSize: $pageSize) {
      homework {
        id
        title
        className
        teacherName
        dueAt
        totalQuestions
        totalStudents
        completedStudents
        completionPercent
      }
      items {
        studentId
        studentName
        studentEmail
        questionsAnswered
        correctAnswers
        totalQuestions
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

function HomeworkResultsContent() {
  const { id } = useParams<{ id: string }>();
  const { gql, accessToken } = useAuth();

  const [page, setPage] = useState(1);
  const [data, setData] = useState<HomeworkResultsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const loadResults = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      setError(null);
      try {
        const res = await gql<{ homeworkResults: HomeworkResultsPage }>(
          HOMEWORK_RESULTS_QUERY,
          { homeworkId: id, page: targetPage, pageSize: 10 },
        );
        setData(res.homeworkResults);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load results');
      } finally {
        setLoading(false);
      }
    },
    [gql, id],
  );

  useEffect(() => {
    loadResults(page);
  }, [page, loadResults]);

  async function handleExportCsv() {
    if (!accessToken) return;
    setExporting(true);
    setExportError(null);
    try {
      const res = await fetch(`${API_URL}/api/homework/${encodeURIComponent(id)}/results.csv`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        credentials: 'include',
      });
      if (!res.ok) {
        throw new Error(`Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition');
      const match = disposition?.match(/filename="([^"]+)"/);
      const filename = match?.[1] ?? 'homework-results.csv';

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Unable to export CSV');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div>
      <Link
        href="/teacher"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to homework list
      </Link>

      {loading && !data && <TableSkeleton rows={5} />}

      {error && !data && (
        <div className="mt-4">
          <ErrorState message={error} onRetry={() => loadResults(page)} />
        </div>
      )}

      {data && (
        <div
          aria-busy={loading}
          className={`mt-4 space-y-6 transition-opacity duration-200 ${loading ? 'pointer-events-none opacity-60' : 'opacity-100'}`}
        >
          {error && <ErrorState message={error} onRetry={() => loadResults(page)} />}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">{data.homework.title}</h1>
                <p className="mt-1 text-sm text-slate-600">
                  {data.homework.className} • Teacher: {data.homework.teacherName} • Due{' '}
                  {new Date(data.homework.dueAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={exporting}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {exporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                Export CSV
              </button>
            </div>

            {exportError && (
              <p role="alert" className="mt-3 text-sm text-red-600">
                {exportError}
              </p>
            )}

            <div className="mt-5 max-w-md">
              <ProgressBar
                percent={data.homework.completionPercent}
                label={`${data.homework.completedStudents} of ${data.homework.totalStudents} students completed`}
              />
            </div>
          </div>

          {data.items.length === 0 ? (
            <EmptyState
              title="No students enrolled"
              description="There are no students in this class yet."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th scope="col" className="px-5 py-3">Student</th>
                      <th scope="col" className="px-5 py-3">Answered</th>
                      <th scope="col" className="px-5 py-3">Correct</th>
                      <th scope="col" className="px-5 py-3">Score</th>
                      <th scope="col" className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.items.map((row) => (
                      <tr key={row.studentId} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <div className="font-medium text-slate-900">{row.studentName}</div>
                          <div className="text-xs text-slate-500">{row.studentEmail}</div>
                        </td>
                        <td className="px-5 py-3.5 text-slate-700">
                          {row.questionsAnswered} / {row.totalQuestions}
                        </td>
                        <td className="px-5 py-3.5 text-slate-700">
                          {row.correctAnswers}
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-slate-900">
                          {row.scorePercent}%
                        </td>
                        <td className="px-5 py-3.5">
                          <StatusBadge status={row.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="px-5 pb-4">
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
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function TeacherResultsPage() {
  return (
    <AppShell allowedRoles={['teacher', 'admin']}>
      <HomeworkResultsContent />
    </AppShell>
  );
}
