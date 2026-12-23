'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, Loader2 } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/AuthProvider';
import { EmptyState, ErrorState, FormSkeleton } from '@/components/StateFeedback';
import { Pagination } from '@/components/Pagination';
import type { ClassSummary, PageResponse, QuestionSummary } from '@/lib/types';

const CLASSES_QUERY = `
  query TeacherClasses {
    classes(page: 1, pageSize: 50) {
      items {
        id
        name
        studentCount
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

const QUESTIONS_QUERY = `
  query QuestionBank($page: Int!, $pageSize: Int!) {
    questions(page: $page, pageSize: $pageSize) {
      items {
        id
        subject
        prompt
        choices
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

const CREATE_HOMEWORK_MUTATION = `
  mutation CreateHomework(
    $classId: ID!
    $title: String!
    $dueAt: String!
    $questionIds: [ID!]!
  ) {
    createHomework(
      classId: $classId
      title: $title
      dueAt: $dueAt
      questionIds: $questionIds
    ) {
      id
    }
  }
`;

function defaultDueDateInput(): string {
  const date = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 16);
}

function CreateHomeworkContent() {
  const { gql } = useAuth();
  const router = useRouter();

  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [questionsPage, setQuestionsPage] = useState<PageResponse<QuestionSummary> | null>(null);
  const [qPage, setQPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [classId, setClassId] = useState('');
  const [title, setTitle] = useState('');
  const [dueAt, setDueAt] = useState(defaultDueDateInput);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<Set<string>>(new Set());

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = useCallback(
    async (targetQPage: number) => {
      setLoading(true);
      setLoadError(null);
      try {
        const [classesRes, questionsRes] = await Promise.all([
          gql<{ classes: PageResponse<ClassSummary> }>(CLASSES_QUERY),
          gql<{ questions: PageResponse<QuestionSummary> }>(QUESTIONS_QUERY, {
            page: targetQPage,
            pageSize: 10,
          }),
        ]);
        setClasses(classesRes.classes.items);
        if (classesRes.classes.items.length > 0 && !classId) {
          setClassId(classesRes.classes.items[0].id);
        }
        setQuestionsPage(questionsRes.questions);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Failed to load form data');
      } finally {
        setLoading(false);
      }
    },
    [gql, classId],
  );

  useEffect(() => {
    loadData(qPage);
  }, [qPage, loadData]);

  function toggleQuestion(id: string) {
    setSelectedQuestionIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!classId) {
      setFormError('Please select a class.');
      return;
    }
    if (title.trim().length < 2) {
      setFormError('Please enter a title (at least 2 characters).');
      return;
    }
    if (selectedQuestionIds.size === 0) {
      setFormError('Please select at least one question.');
      return;
    }

    const dueIso = new Date(dueAt).toISOString();
    setSubmitting(true);
    try {
      const res = await gql<{ createHomework: { id: string } }>(CREATE_HOMEWORK_MUTATION, {
        classId,
        title: title.trim(),
        dueAt: dueIso,
        questionIds: Array.from(selectedQuestionIds),
      });
      router.push(`/teacher/${res.createHomework.id}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create homework');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6">
        <Link
          href="/teacher"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to homework list
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Create Homework</h1>
        <p className="mt-1 text-sm text-slate-600">
          Assign questions from your institute&apos;s question bank to one of your classes.
        </p>
      </div>

      {loading && !questionsPage && <FormSkeleton questionRows={5} />}

      {loadError && <ErrorState message={loadError} onRetry={() => loadData(qPage)} />}

      {!loadError && !loading && classes.length === 0 && (
        <EmptyState
          title="No classes assigned to you"
          description="Ask your institute admin to assign a class before creating homework."
        />
      )}

      {!loadError && questionsPage && classes.length > 0 && (
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="hw-title" className="mb-1 block text-sm font-medium text-slate-700">
                Homework title
              </label>
              <input
                id="hw-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Week 4 Multiplication Sprint"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label htmlFor="hw-class" className="mb-1 block text-sm font-medium text-slate-700">
                Class
              </label>
              <select
                id="hw-class"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name} ({cls.studentCount} students)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="hw-due" className="mb-1 block text-sm font-medium text-slate-700">
                Due date &amp; time
              </label>
              <input
                id="hw-due"
                type="datetime-local"
                required
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">Select questions</span>
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                {selectedQuestionIds.size} selected
              </span>
            </div>

            {questionsPage.items.length === 0 ? (
              <EmptyState
                title="No questions available"
                description="Your institute does not have any questions in the bank yet."
              />
            ) : (
              <div
                aria-busy={loading}
                className={`divide-y divide-slate-200 rounded-lg border border-slate-200 transition-opacity duration-200 ${
                  loading ? 'pointer-events-none opacity-60' : 'opacity-100'
                }`}
              >
                {questionsPage.items.map((q) => {
                  const checked = selectedQuestionIds.has(q.id);
                  return (
                    <label
                      key={q.id}
                      className={`flex cursor-pointer items-start gap-3 p-3.5 transition ${
                        checked ? 'bg-indigo-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleQuestion(q.id)}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                            {q.subject}
                          </span>
                          {checked && <Check className="h-3.5 w-3.5 text-indigo-600" />}
                        </div>
                        <p className="mt-1 text-sm font-medium text-slate-900">{q.prompt}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Choices: {q.choices.join(' · ')}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            <Pagination
              page={questionsPage.page}
              totalPages={questionsPage.totalPages}
              totalCount={questionsPage.totalCount}
              pageSize={questionsPage.pageSize}
              hasNextPage={questionsPage.hasNextPage}
              hasPreviousPage={questionsPage.hasPreviousPage}
              onPageChange={setQPage}
            />
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {formError}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <Link
              href="/teacher"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? 'Creating...' : 'Assign homework'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function NewHomeworkPage() {
  return (
    <AppShell allowedRoles={['teacher']}>
      <CreateHomeworkContent />
    </AppShell>
  );
}
