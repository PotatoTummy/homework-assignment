import { and, asc, count, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '../db/index.js';
import {
  attempts,
  classes,
  homework,
  homeworkQuestions,
  questions,
  users,
} from '../db/schema.js';
import type { AccessTokenPayload } from '../auth/jwt.js';
import {
  buildPage,
  normalizePagination,
  type PageResult,
  type PaginationInput,
} from '../graphql/pagination.js';
import { badInput, conflict, forbidden, notFound } from './errors.js';

export type HomeworkStatus = 'NOT_STARTED' | 'DONE' | 'OVERDUE';

const uuidSchema = z.string().uuid();

export function computeHomeworkStatus(
  answeredCount: number,
  totalQuestions: number,
  dueAt: Date,
  now: Date = new Date(),
): HomeworkStatus {
  if (totalQuestions > 0 && answeredCount >= totalQuestions) {
    return 'DONE';
  }
  if (now.getTime() > dueAt.getTime()) {
    return 'OVERDUE';
  }
  return 'NOT_STARTED';
}

export function computeScorePercent(correctCount: number, totalQuestions: number): number {
  if (totalQuestions <= 0) return 0;
  return Math.round((correctCount / totalQuestions) * 100);
}

export interface HomeworkSummary {
  id: string;
  title: string;
  classId: string;
  className: string;
  teacherId: string;
  teacherName: string;
  dueAt: string;
  createdAt: string;
  totalQuestions: number;
  totalStudents: number;
  completedStudents: number;
  completionPercent: number;
}

export interface StudentHomeworkItem {
  id: string;
  title: string;
  classId: string;
  className: string;
  dueAt: string;
  createdAt: string;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  scorePercent: number;
  status: HomeworkStatus;
}

export interface HomeworkDetailQuestion {
  id: string;
  subject: string;
  prompt: string;
  choices: string[];
  correctAnswer: string | null;
  position: number;
  attempt: {
    id: string;
    correct: boolean;
    answeredAt: string;
  } | null;
}

export interface HomeworkDetail {
  id: string;
  title: string;
  classId: string;
  className: string;
  dueAt: string;
  createdAt: string;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  scorePercent: number;
  status: HomeworkStatus;
  questions: HomeworkDetailQuestion[];
}

export interface StudentResultRow {
  studentId: string;
  studentName: string;
  studentEmail: string;
  questionsAnswered: number;
  correctAnswers: number;
  totalQuestions: number;
  scorePercent: number;
  status: HomeworkStatus;
}

export interface HomeworkResultsPage extends PageResult<StudentResultRow> {
  homework: HomeworkSummary;
}

function assertValidUuid(id: string, label: string): void {
  if (!uuidSchema.safeParse(id).success) {
    throw badInput(`Invalid ${label}`);
  }
}

async function buildHomeworkSummary(
  db: Database,
  hw: typeof homework.$inferSelect,
): Promise<HomeworkSummary> {
  const [[cls], [teacher], [qCountRow], classStudents, hwAttempts] = await Promise.all([
    db.select({ name: classes.name, teacherId: classes.teacherId }).from(classes).where(eq(classes.id, hw.classId)).limit(1),
    db.select({ name: users.name }).from(users).where(eq(users.id, hw.createdBy)).limit(1),
    db
      .select({ total: count() })
      .from(homeworkQuestions)
      .where(eq(homeworkQuestions.homeworkId, hw.id)),
    db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.classId, hw.classId), eq(users.role, 'student'))),
    db
      .select({ studentId: attempts.studentId })
      .from(attempts)
      .where(eq(attempts.homeworkId, hw.id)),
  ]);

  const totalQuestions = qCountRow?.total ?? 0;
  const studentIds = new Set(classStudents.map((s) => s.id));
  const attemptsByStudent = new Map<string, number>();

  for (const att of hwAttempts) {
    if (!studentIds.has(att.studentId)) continue;
    attemptsByStudent.set(att.studentId, (attemptsByStudent.get(att.studentId) ?? 0) + 1);
  }

  let completedStudents = 0;
  if (totalQuestions > 0) {
    for (const student of classStudents) {
      if ((attemptsByStudent.get(student.id) ?? 0) >= totalQuestions) {
        completedStudents++;
      }
    }
  }

  const totalStudents = classStudents.length;
  const completionPercent =
    totalStudents > 0 ? Math.round((completedStudents / totalStudents) * 100) : 0;

  return {
    id: hw.id,
    title: hw.title,
    classId: hw.classId,
    className: cls?.name ?? 'Unknown class',
    teacherId: cls?.teacherId ?? hw.createdBy,
    teacherName: teacher?.name ?? 'Unknown teacher',
    dueAt: hw.dueAt.toISOString(),
    createdAt: hw.createdAt.toISOString(),
    totalQuestions,
    totalStudents,
    completedStudents,
    completionPercent,
  };
}

export async function createHomework(
  db: Database,
  actor: AccessTokenPayload,
  input: { classId: string; title: string; dueAt: string; questionIds: string[] },
): Promise<HomeworkSummary> {
  if (actor.role !== 'teacher') {
    throw forbidden('Only teachers can create homework');
  }

  assertValidUuid(input.classId, 'classId');

  const title = input.title.trim();
  if (title.length < 2 || title.length > 160) {
    throw badInput('Title must be between 2 and 160 characters');
  }

  const dueDate = new Date(input.dueAt);
  if (Number.isNaN(dueDate.getTime())) {
    throw badInput('dueAt must be a valid ISO date string');
  }

  const uniqueQuestionIds = Array.from(new Set(input.questionIds));
  if (uniqueQuestionIds.length === 0) {
    throw badInput('At least one question must be selected');
  }
  if (uniqueQuestionIds.length > 50) {
    throw badInput('A homework assignment cannot exceed 50 questions');
  }
  for (const qid of uniqueQuestionIds) {
    assertValidUuid(qid, 'questionId');
  }

  // Verify class exists, belongs to actor's institute, and is owned by actor
  const [cls] = await db.select().from(classes).where(eq(classes.id, input.classId)).limit(1);
  if (!cls || cls.instituteId !== actor.instituteId) {
    throw forbidden('You cannot assign homework to this class');
  }
  if (cls.teacherId !== actor.sub) {
    throw forbidden('Teachers can only create homework for their own classes');
  }

  // Verify every question belongs to the teacher's institute
  const validQuestions = await db
    .select({ id: questions.id })
    .from(questions)
    .where(
      and(
        eq(questions.instituteId, actor.instituteId),
        inArray(questions.id, uniqueQuestionIds),
      ),
    );

  if (validQuestions.length !== uniqueQuestionIds.length) {
    throw forbidden('One or more selected questions are not available in your institute');
  }

  const created = await db.transaction(async (tx) => {
    const [hw] = await tx
      .insert(homework)
      .values({
        instituteId: actor.instituteId,
        classId: cls.id,
        createdBy: actor.sub,
        title,
        dueAt: dueDate,
      })
      .returning();

    await tx.insert(homeworkQuestions).values(
      uniqueQuestionIds.map((questionId, idx) => ({
        homeworkId: hw.id,
        questionId,
        position: idx + 1,
      })),
    );

    return hw;
  });

  return buildHomeworkSummary(db, created);
}

export async function listHomeworkForStaff(
  db: Database,
  actor: AccessTokenPayload,
  paginationInput: PaginationInput,
): Promise<PageResult<HomeworkSummary>> {
  if (actor.role !== 'teacher' && actor.role !== 'admin') {
    throw forbidden('Only teachers and admins can view this homework list');
  }

  const pagination = normalizePagination(paginationInput, 10, 50);

  let condition;
  if (actor.role === 'admin') {
    condition = eq(homework.instituteId, actor.instituteId);
  } else {
    const teacherClasses = await db
      .select({ id: classes.id })
      .from(classes)
      .where(and(eq(classes.instituteId, actor.instituteId), eq(classes.teacherId, actor.sub)));

    if (teacherClasses.length === 0) {
      return buildPage([], 0, pagination);
    }

    condition = and(
      eq(homework.instituteId, actor.instituteId),
      inArray(
        homework.classId,
        teacherClasses.map((c) => c.id),
      ),
    );
  }

  const [{ total }] = await db.select({ total: count() }).from(homework).where(condition);

  const hwRows = await db
    .select()
    .from(homework)
    .where(condition)
    .orderBy(desc(homework.createdAt))
    .limit(pagination.pageSize)
    .offset(pagination.offset);

  const items = await Promise.all(hwRows.map((hw) => buildHomeworkSummary(db, hw)));
  return buildPage(items, total, pagination);
}

export async function listMyHomework(
  db: Database,
  actor: AccessTokenPayload,
  paginationInput: PaginationInput,
): Promise<PageResult<StudentHomeworkItem>> {
  if (actor.role !== 'student') {
    throw forbidden('Only students can access myHomework');
  }

  const pagination = normalizePagination(paginationInput, 10, 50);
  if (!actor.classId) {
    return buildPage([], 0, pagination);
  }

  const condition = and(
    eq(homework.instituteId, actor.instituteId),
    eq(homework.classId, actor.classId),
  );

  const [{ total }] = await db.select({ total: count() }).from(homework).where(condition);

  const hwRows = await db
    .select({
      hw: homework,
      className: classes.name,
    })
    .from(homework)
    .innerJoin(classes, eq(homework.classId, classes.id))
    .where(condition)
    .orderBy(desc(homework.createdAt))
    .limit(pagination.pageSize)
    .offset(pagination.offset);

  if (hwRows.length === 0) {
    return buildPage([], total, pagination);
  }

  const hwIds = hwRows.map((r) => r.hw.id);
  const [hwQuestionRows, studentAttempts] = await Promise.all([
    db
      .select({ homeworkId: homeworkQuestions.homeworkId })
      .from(homeworkQuestions)
      .where(inArray(homeworkQuestions.homeworkId, hwIds)),
    db
      .select({
        homeworkId: attempts.homeworkId,
        correct: attempts.correct,
      })
      .from(attempts)
      .where(and(eq(attempts.studentId, actor.sub), inArray(attempts.homeworkId, hwIds))),
  ]);

  const questionCountByHw = new Map<string, number>();
  for (const row of hwQuestionRows) {
    questionCountByHw.set(row.homeworkId, (questionCountByHw.get(row.homeworkId) ?? 0) + 1);
  }

  const attemptStatsByHw = new Map<string, { answered: number; correct: number }>();
  for (const att of studentAttempts) {
    const current = attemptStatsByHw.get(att.homeworkId) ?? { answered: 0, correct: 0 };
    current.answered++;
    if (att.correct) current.correct++;
    attemptStatsByHw.set(att.homeworkId, current);
  }

  const now = new Date();
  const items: StudentHomeworkItem[] = hwRows.map(({ hw, className }) => {
    const totalQuestions = questionCountByHw.get(hw.id) ?? 0;
    const stats = attemptStatsByHw.get(hw.id) ?? { answered: 0, correct: 0 };
    return {
      id: hw.id,
      title: hw.title,
      classId: hw.classId,
      className,
      dueAt: hw.dueAt.toISOString(),
      createdAt: hw.createdAt.toISOString(),
      totalQuestions,
      answeredCount: stats.answered,
      correctCount: stats.correct,
      scorePercent: computeScorePercent(stats.correct, totalQuestions),
      status: computeHomeworkStatus(stats.answered, totalQuestions, hw.dueAt, now),
    };
  });

  return buildPage(items, total, pagination);
}

async function loadAuthorizedHomeworkForStaff(
  db: Database,
  actor: AccessTokenPayload,
  homeworkId: string,
): Promise<{ hw: typeof homework.$inferSelect; cls: typeof classes.$inferSelect }> {
  if (actor.role !== 'teacher' && actor.role !== 'admin') {
    throw forbidden('Only teachers and admins can view homework results');
  }

  assertValidUuid(homeworkId, 'homeworkId');

  const [hw] = await db.select().from(homework).where(eq(homework.id, homeworkId)).limit(1);
  if (!hw) {
    throw notFound('Homework not found');
  }

  if (hw.instituteId !== actor.instituteId) {
    throw forbidden('You cannot access homework from another institute');
  }

  const [cls] = await db.select().from(classes).where(eq(classes.id, hw.classId)).limit(1);
  if (!cls || cls.instituteId !== actor.instituteId) {
    throw forbidden('You cannot access homework from another institute');
  }

  if (actor.role === 'teacher' && cls.teacherId !== actor.sub) {
    throw forbidden('Teachers can only view results for their own classes');
  }

  return { hw, cls };
}

export async function getHomeworkDetail(
  db: Database,
  actor: AccessTokenPayload,
  homeworkId: string,
): Promise<HomeworkDetail> {
  assertValidUuid(homeworkId, 'homeworkId');

  const [hw] = await db.select().from(homework).where(eq(homework.id, homeworkId)).limit(1);
  if (!hw) {
    throw notFound('Homework not found');
  }

  if (hw.instituteId !== actor.instituteId) {
    throw forbidden('You cannot access homework from another institute');
  }

  const [cls] = await db.select().from(classes).where(eq(classes.id, hw.classId)).limit(1);
  if (!cls) {
    throw notFound('Class not found');
  }

  if (actor.role === 'student') {
    if (!actor.classId || actor.classId !== hw.classId) {
      throw forbidden('You can only view homework assigned to your class');
    }
  } else if (actor.role === 'teacher') {
    if (cls.teacherId !== actor.sub) {
      throw forbidden('Teachers can only view homework for their own classes');
    }
  }

  const qRows = await db
    .select({
      id: questions.id,
      subject: questions.subject,
      prompt: questions.prompt,
      choices: questions.choices,
      correctAnswer: questions.correctAnswer,
      position: homeworkQuestions.position,
    })
    .from(homeworkQuestions)
    .innerJoin(questions, eq(homeworkQuestions.questionId, questions.id))
    .where(eq(homeworkQuestions.homeworkId, hw.id))
    .orderBy(asc(homeworkQuestions.position));

  const studentAttemptMap = new Map<string, { id: string; correct: boolean; answeredAt: string }>();
  let correctCount = 0;

  if (actor.role === 'student') {
    const myAttempts = await db
      .select()
      .from(attempts)
      .where(and(eq(attempts.homeworkId, hw.id), eq(attempts.studentId, actor.sub)));

    for (const att of myAttempts) {
      if (att.correct) correctCount++;
      studentAttemptMap.set(att.questionId, {
        id: att.id,
        correct: att.correct,
        answeredAt: att.answeredAt.toISOString(),
      });
    }
  }

  const totalQuestions = qRows.length;
  const answeredCount = studentAttemptMap.size;

  return {
    id: hw.id,
    title: hw.title,
    classId: hw.classId,
    className: cls.name,
    dueAt: hw.dueAt.toISOString(),
    createdAt: hw.createdAt.toISOString(),
    totalQuestions,
    answeredCount,
    correctCount,
    scorePercent: computeScorePercent(correctCount, totalQuestions),
    status: computeHomeworkStatus(answeredCount, totalQuestions, hw.dueAt),
    questions: qRows.map((q) => ({
      id: q.id,
      subject: q.subject,
      prompt: q.prompt,
      choices: q.choices,
      // Returned to support the assignment's client-evaluated submitAttempt(..., correct) contract.
      // See README for server-side grading hardening recommendations.
      correctAnswer: q.correctAnswer,
      position: q.position,
      attempt: studentAttemptMap.get(q.id) ?? null,
    })),
  };
}

export async function submitAttempt(
  db: Database,
  actor: AccessTokenPayload,
  input: { homeworkId: string; questionId: string; correct: boolean },
) {
  if (actor.role !== 'student') {
    throw forbidden('Only students can submit attempts');
  }

  assertValidUuid(input.homeworkId, 'homeworkId');
  assertValidUuid(input.questionId, 'questionId');

  const [hw] = await db
    .select()
    .from(homework)
    .where(eq(homework.id, input.homeworkId))
    .limit(1);

  if (!hw || hw.instituteId !== actor.instituteId) {
    throw forbidden('You cannot submit attempts for this homework');
  }

  if (!actor.classId || actor.classId !== hw.classId) {
    throw forbidden('You can only submit attempts for your own homework');
  }

  const [hq] = await db
    .select()
    .from(homeworkQuestions)
    .where(
      and(
        eq(homeworkQuestions.homeworkId, hw.id),
        eq(homeworkQuestions.questionId, input.questionId),
      ),
    )
    .limit(1);

  if (!hq) {
    throw badInput('Question does not belong to this homework');
  }

  // Enforce single locked attempt per student per question
  const [existing] = await db
    .select({ id: attempts.id })
    .from(attempts)
    .where(
      and(
        eq(attempts.homeworkId, hw.id),
        eq(attempts.studentId, actor.sub),
        eq(attempts.questionId, input.questionId),
      ),
    )
    .limit(1);

  if (existing) {
    throw conflict('This question has already been answered and is locked');
  }

  let inserted;
  try {
    [inserted] = await db
      .insert(attempts)
      .values({
        homeworkId: hw.id,
        questionId: input.questionId,
        studentId: actor.sub,
        correct: input.correct,
      })
      .returning();
  } catch (err: unknown) {
    const pgCode = (err as { code?: string; cause?: { code?: string } })?.code ??
      (err as { cause?: { code?: string } })?.cause?.code;
    if (pgCode === '23505') {
      throw conflict('This question has already been answered and is locked');
    }
    throw err;
  }

  const [[qCountRow], myAttempts] = await Promise.all([
    db
      .select({ total: count() })
      .from(homeworkQuestions)
      .where(eq(homeworkQuestions.homeworkId, hw.id)),
    db
      .select({ correct: attempts.correct })
      .from(attempts)
      .where(and(eq(attempts.homeworkId, hw.id), eq(attempts.studentId, actor.sub))),
  ]);

  const totalQuestions = qCountRow?.total ?? 0;
  const answeredCount = myAttempts.length;
  const correctCount = myAttempts.filter((a) => a.correct).length;

  return {
    id: inserted.id,
    homeworkId: inserted.homeworkId,
    questionId: inserted.questionId,
    correct: inserted.correct,
    answeredAt: inserted.answeredAt.toISOString(),
    answeredCount,
    correctCount,
    totalQuestions,
    scorePercent: computeScorePercent(correctCount, totalQuestions),
    homeworkStatus: computeHomeworkStatus(answeredCount, totalQuestions, hw.dueAt),
  };
}

export async function getHomeworkResults(
  db: Database,
  actor: AccessTokenPayload,
  homeworkId: string,
  paginationInput: PaginationInput,
): Promise<HomeworkResultsPage> {
  const { hw } = await loadAuthorizedHomeworkForStaff(db, actor, homeworkId);
  const pagination = normalizePagination(paginationInput, 20, 100);

  const studentFilter = and(eq(users.classId, hw.classId), eq(users.role, 'student'));

  const [[{ total }], studentRows, [qCountRow], summary] = await Promise.all([
    db.select({ total: count() }).from(users).where(studentFilter),
    db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(studentFilter)
      .orderBy(asc(users.name))
      .limit(pagination.pageSize)
      .offset(pagination.offset),
    db
      .select({ total: count() })
      .from(homeworkQuestions)
      .where(eq(homeworkQuestions.homeworkId, hw.id)),
    buildHomeworkSummary(db, hw),
  ]);

  const totalQuestions = qCountRow?.total ?? 0;
  const attemptRows =
    studentRows.length > 0
      ? await db
          .select({
            studentId: attempts.studentId,
            correct: attempts.correct,
          })
          .from(attempts)
          .where(
            and(
              eq(attempts.homeworkId, hw.id),
              inArray(
                attempts.studentId,
                studentRows.map((s) => s.id),
              ),
            ),
          )
      : [];

  const statsMap = new Map<string, { answered: number; correct: number }>();
  for (const row of attemptRows) {
    const stat = statsMap.get(row.studentId) ?? { answered: 0, correct: 0 };
    stat.answered++;
    if (row.correct) stat.correct++;
    statsMap.set(row.studentId, stat);
  }

  const now = new Date();
  const items: StudentResultRow[] = studentRows.map((s) => {
    const stat = statsMap.get(s.id) ?? { answered: 0, correct: 0 };
    return {
      studentId: s.id,
      studentName: s.name,
      studentEmail: s.email,
      questionsAnswered: stat.answered,
      correctAnswers: stat.correct,
      totalQuestions,
      scorePercent: computeScorePercent(stat.correct, totalQuestions),
      status: computeHomeworkStatus(stat.answered, totalQuestions, hw.dueAt, now),
    };
  });

  return {
    ...buildPage(items, total, pagination),
    homework: summary,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  // Prevent CSV formula injection when opened in Excel / Google Sheets
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export async function exportHomeworkResultsCsv(
  db: Database,
  actor: AccessTokenPayload,
  homeworkId: string,
): Promise<{ filename: string; csv: string }> {
  const { hw } = await loadAuthorizedHomeworkForStaff(db, actor, homeworkId);

  const [studentRows, [qCountRow], attemptRows] = await Promise.all([
    db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(and(eq(users.classId, hw.classId), eq(users.role, 'student')))
      .orderBy(asc(users.name)),
    db
      .select({ total: count() })
      .from(homeworkQuestions)
      .where(eq(homeworkQuestions.homeworkId, hw.id)),
    db
      .select({ studentId: attempts.studentId, correct: attempts.correct })
      .from(attempts)
      .where(eq(attempts.homeworkId, hw.id)),
  ]);

  const totalQuestions = qCountRow?.total ?? 0;
  const statsMap = new Map<string, { answered: number; correct: number }>();
  for (const row of attemptRows) {
    const stat = statsMap.get(row.studentId) ?? { answered: 0, correct: 0 };
    stat.answered++;
    if (row.correct) stat.correct++;
    statsMap.set(row.studentId, stat);
  }

  const now = new Date();
  const header = [
    'Student Name',
    'Email',
    'Questions Answered',
    'Total Questions',
    'Correct Answers',
    'Score %',
    'Status',
  ];

  const lines = [
    header.map(escapeCsvCell).join(','),
    ...studentRows.map((s) => {
      const stat = statsMap.get(s.id) ?? { answered: 0, correct: 0 };
      const status = computeHomeworkStatus(stat.answered, totalQuestions, hw.dueAt, now);
      return [
        s.name,
        s.email,
        stat.answered,
        totalQuestions,
        stat.correct,
        computeScorePercent(stat.correct, totalQuestions),
        status,
      ]
        .map(escapeCsvCell)
        .join(',');
    }),
  ];

  const safeTitle = hw.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'homework';
  return {
    filename: `${safeTitle}-results.csv`,
    csv: lines.join('\n') + '\n',
  };
}
