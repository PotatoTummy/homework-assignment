'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  Trophy,
  XCircle,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/AuthProvider';
import {
  EmptyState,
  ErrorState,
  QuestionRunnerSkeleton,
} from '@/components/StateFeedback';
import { StatusBadge } from '@/components/StatusBadge';
import { ProgressBar } from '@/components/ProgressBar';
import type { HomeworkDetail, HomeworkStatus } from '@/lib/types';

const HOMEWORK_DETAIL_QUERY = `
  query HomeworkDetail($id: ID!) {
    homework(id: $id) {
      id
      title
      className
      dueAt
      totalQuestions
      answeredCount
      correctCount
      scorePercent
      status
      questions {
        id
        subject
        prompt
        choices
        correctAnswer
        position
        attempt {
          id
          correct
          answeredAt
        }
      }
    }
  }
`;

const SUBMIT_ATTEMPT_MUTATION = `
  mutation SubmitAttempt($homeworkId: ID!, $questionId: ID!, $correct: Boolean!) {
    submitAttempt(homeworkId: $homeworkId, questionId: $questionId, correct: $correct) {
      id
      homeworkId
      questionId
      correct
      answeredAt
      answeredCount
      correctCount
      totalQuestions
      scorePercent
      homeworkStatus
    }
  }
`;

interface AttemptResponse {
  id: string;
  homeworkId: string;
  questionId: string;
  correct: boolean;
  answeredAt: string;
  answeredCount: number;
  correctCount: number;
  totalQuestions: number;
  scorePercent: number;
  homeworkStatus: HomeworkStatus;
}

function StudentHomeworkRunnerContent() {
  const { id } = useParams<{ id: string }>();
  const { gql } = useAuth();

  const [hw, setHw] = useState<HomeworkDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedChoices, setSelectedChoices] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await gql<{ homework: HomeworkDetail }>(HOMEWORK_DETAIL_QUERY, { id });
      const detail = res.homework;
      setHw(detail);
      // Resume on the first unanswered question when returning to an in-progress homework.
      const firstOpenIdx = detail.questions.findIndex((q) => q.attempt === null);
      setCurrentIndex(firstOpenIdx >= 0 ? firstOpenIdx : 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load homework');
    } finally {
      setLoading(false);
    }
  }, [gql, id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  async function handleSubmitQuestion(questionId: string, correctAnswer: string | null) {
    if (!hw) return;
    const chosen = selectedChoices[questionId];
    if (!chosen) return;

    setSubmitError(null);
    setSubmittingId(questionId);
    const isCorrect = correctAnswer !== null && chosen === correctAnswer;

    try {
      const res = await gql<{ submitAttempt: AttemptResponse }>(SUBMIT_ATTEMPT_MUTATION, {
        homeworkId: hw.id,
        questionId,
        correct: isCorrect,
      });
      const result = res.submitAttempt;
      setHw((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          answeredCount: result.answeredCount,
          correctCount: result.correctCount,
          totalQuestions: result.totalQuestions,
          scorePercent: result.scorePercent,
          status: result.homeworkStatus,
          questions: prev.questions.map((q) =>
            q.id === questionId
              ? {
                  ...q,
                  attempt: {
                    id: result.id,
                    correct: result.correct,
                    answeredAt: result.answeredAt,
                  },
                }
              : q,
          ),
        };
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit answer');
    } finally {
      setSubmittingId(null);
    }
  }

  function goToNextUnanswered() {
    if (!hw) return;
    for (let offset = 1; offset <= hw.questions.length; offset++) {
      const candidate = (currentIndex + offset) % hw.questions.length;
      if (hw.questions[candidate].attempt === null) {
        setCurrentIndex(candidate);
        setSubmitError(null);
        return;
      }
    }
    if (currentIndex < hw.questions.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setSubmitError(null);
    }
  }

  const currentQuestion = hw?.questions[currentIndex] ?? null;
  const isLocked = currentQuestion?.attempt !== null;
  const isSubmitting = currentQuestion !== null && submittingId === currentQuestion.id;
  const selected = currentQuestion ? selectedChoices[currentQuestion.id] : undefined;
  const hasMoreUnanswered = hw ? hw.answeredCount < hw.totalQuestions : false;

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href="/student"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to my homework
      </Link>

      {loading && <QuestionRunnerSkeleton />}

      {!loading && error && (
        <div className="mt-4">
          <ErrorState message={error} onRetry={loadDetail} />
        </div>
      )}

      {!loading && !error && hw && (
        <div className="mt-4 space-y-5">
          {/* Homework header & progress */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">{hw.title}</h1>
                <p className="mt-1 text-sm text-slate-600">
                  {hw.className} • Due {new Date(hw.dueAt).toLocaleString()}
                </p>
              </div>
              <StatusBadge status={hw.status} />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-6 text-sm text-slate-700">
              <span>
                Answered:{' '}
                <strong className="text-slate-900">
                  {hw.answeredCount} / {hw.totalQuestions}
                </strong>
              </span>
              <span>
                Score: <strong className="text-slate-900">{hw.scorePercent}%</strong>
              </span>
            </div>

            <div className="mt-4">
              <ProgressBar
                percent={
                  hw.totalQuestions > 0 ? (hw.answeredCount / hw.totalQuestions) * 100 : 0
                }
                label="Questions completed"
              />
            </div>

            <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
              <Lock className="h-3.5 w-3.5" />
              Answers are locked after submission — each question can only be attempted once.
            </p>
          </div>

          {/* Completion summary banner */}
          {hw.status === 'DONE' && (
            <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <Trophy className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-sm font-bold">Homework completed!</h2>
                  <p className="text-sm text-emerald-800">
                    You scored {hw.correctCount} / {hw.totalQuestions} ({hw.scorePercent}%). You
                    can review any question below.
                  </p>
                </div>
              </div>
              <Link
                href="/student"
                className="shrink-0 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                Back to list
              </Link>
            </div>
          )}

          {hw.questions.length === 0 ? (
            <EmptyState
              title="No questions in this homework"
              description="Check back later or let your teacher know."
            />
          ) : (
            <>
              {/* Stepper navigation pills */}
              <nav aria-label="Question navigator" className="flex flex-wrap gap-2">
                {hw.questions.map((q, idx) => {
                  const active = idx === currentIndex;
                  const attempt = q.attempt;

                  let pillClass =
                    'border-slate-300 bg-white text-slate-700 hover:border-slate-400';
                  if (attempt?.correct === true) {
                    pillClass = 'border-emerald-300 bg-emerald-50 text-emerald-800';
                  } else if (attempt?.correct === false) {
                    pillClass = 'border-red-300 bg-red-50 text-red-800';
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx);
                        setSubmitError(null);
                      }}
                      aria-current={active ? 'step' : undefined}
                      className={`inline-flex h-9 min-w-11 items-center justify-center gap-1 rounded-lg border px-2.5 text-sm font-semibold transition ${pillClass} ${
                        active ? 'ring-2 ring-indigo-600 ring-offset-1' : ''
                      }`}
                    >
                      <span>{idx + 1}</span>
                      {attempt?.correct === true && (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      )}
                      {attempt?.correct === false && (
                        <XCircle className="h-3.5 w-3.5 text-red-600" />
                      )}
                    </button>
                  );
                })}
              </nav>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                  {submitError}
                </div>
              )}

              {/* Focused single-question card */}
              {currentQuestion && (
                <section
                  key={currentQuestion.id}
                  className={`rounded-xl border p-6 shadow-xs transition ${
                    isLocked
                      ? currentQuestion.attempt?.correct
                        ? 'border-emerald-200 bg-emerald-50/35'
                        : 'border-red-200 bg-red-50/35'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                        Question {currentIndex + 1} of {hw.questions.length}
                      </span>
                      <span>{currentQuestion.subject}</span>
                    </div>

                    {isLocked && (
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold ${
                          currentQuestion.attempt?.correct
                            ? 'text-emerald-700'
                            : 'text-red-700'
                        }`}
                      >
                        {currentQuestion.attempt?.correct ? (
                          <>
                            <CheckCircle2 className="h-4 w-4" />
                            Correct
                          </>
                        ) : (
                          <>
                            <XCircle className="h-4 w-4" />
                            Incorrect
                          </>
                        )}
                      </span>
                    )}
                  </div>

                  <h2 className="mt-3 text-lg font-semibold text-slate-900">
                    {currentQuestion.prompt}
                  </h2>

                  <fieldset
                    disabled={isLocked || isSubmitting}
                    className="mt-5 space-y-2"
                  >
                    <legend className="sr-only">
                      Answer choices for question {currentIndex + 1}
                    </legend>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {currentQuestion.choices.map((choice) => {
                        const isSelected = selected === choice;
                        return (
                          <label
                            key={choice}
                            className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-sm font-medium transition ${
                              isLocked
                                ? 'cursor-not-allowed border-slate-200 bg-white/70 text-slate-500'
                                : isSelected
                                  ? 'cursor-pointer border-indigo-600 bg-indigo-50 text-indigo-900 ring-1 ring-indigo-600'
                                  : 'cursor-pointer border-slate-200 bg-white text-slate-800 hover:border-indigo-300 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`question-${currentQuestion.id}`}
                              value={choice}
                              checked={isSelected}
                              onChange={() =>
                                setSelectedChoices((prev) => ({
                                  ...prev,
                                  [currentQuestion.id]: choice,
                                }))
                              }
                              className="h-4 w-4 border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span>{choice}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  {isLocked && (
                    <p className="mt-4 text-xs text-slate-500">
                      Submitted at{' '}
                      {new Date(currentQuestion.attempt!.answeredAt).toLocaleString()} (locked)
                    </p>
                  )}

                  {/* Navigation & submit footer */}
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-4">
                    <button
                      type="button"
                      disabled={currentIndex === 0}
                      onClick={() => {
                        setCurrentIndex((prev) => Math.max(0, prev - 1));
                        setSubmitError(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      Previous
                    </button>

                    <div className="flex items-center gap-2.5">
                      {!isLocked && (
                        <button
                          type="button"
                          disabled={!selected || isSubmitting}
                          onClick={() =>
                            handleSubmitQuestion(
                              currentQuestion.id,
                              currentQuestion.correctAnswer,
                            )
                          }
                          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                          {isSubmitting ? 'Submitting...' : 'Submit answer'}
                        </button>
                      )}

                      {isLocked && hasMoreUnanswered && (
                        <button
                          type="button"
                          onClick={goToNextUnanswered}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                        >
                          Next question
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      )}

                      {currentIndex < hw.questions.length - 1 &&
                        (!isLocked || !hasMoreUnanswered) && (
                          <button
                            type="button"
                            onClick={() => {
                              setCurrentIndex((prev) =>
                                Math.min(hw.questions.length - 1, prev + 1),
                              );
                              setSubmitError(null);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Next
                            <ArrowRight className="h-4 w-4" />
                          </button>
                        )}
                    </div>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function StudentHomeworkPage() {
  return (
    <AppShell allowedRoles={['student']}>
      <StudentHomeworkRunnerContent />
    </AppShell>
  );
}
