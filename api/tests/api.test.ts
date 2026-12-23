import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asc, eq, sql } from 'drizzle-orm';
import { createDb } from '../src/db/index.js';
import { runMigrations } from '../src/db/migrate.js';
import { DEMO_PASSWORD, seedDatabase } from '../src/db/seed.js';
import { classes, homework, homeworkQuestions, institutes, questions, users } from '../src/db/schema.js';
import { createApp } from '../src/app.js';
import { REFRESH_COOKIE_NAME } from '../src/auth/cookies.js';

const testDbUrl =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgres://eduzo:eduzo_dev_password@localhost:5432/eduzo_test';

const { pool, db } = createDb(testDbUrl);
const { handleRequest } = createApp(db);

interface GraphQLResult<T> {
  data?: T;
  errors?: Array<{ message: string; extensions?: { code?: string } }>;
}

async function execGraphQL<T>(
  query: string,
  variables?: Record<string, unknown>,
  options?: { accessToken?: string; cookie?: string },
): Promise<{ body: GraphQLResult<T>; setCookies: string[]; status: number }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options?.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }
  if (options?.cookie) {
    headers.Cookie = options.cookie;
  }

  const res = await handleRequest(
    new Request('http://localhost:4000/graphql', {
      method: 'POST',
      headers,
      body: JSON.stringify({ query, variables }),
    }),
  );

  const body = (await res.json()) as GraphQLResult<T>;
  return {
    body,
    setCookies: res.headers.getSetCookie(),
    status: res.status,
  };
}

function extractRefreshCookie(setCookies: string[]): string | undefined {
  for (const header of setCookies) {
    if (header.startsWith(`${REFRESH_COOKIE_NAME}=`)) {
      return header.split(';')[0];
    }
  }
  return undefined;
}

async function loginAs(email: string, password = DEMO_PASSWORD) {
  const res = await execGraphQL<{
    login: { accessToken: string; user: { id: string; role: string; instituteId: string } };
  }>(
    `
      mutation Login($email: String!, $password: String!) {
        login(email: $email, password: $password) {
          accessToken
          user { id role instituteId }
        }
      }
    `,
    { email, password },
  );
  expect(res.body.errors).toBeUndefined();
  const refreshCookie = extractRefreshCookie(res.setCookies);
  return {
    token: res.body.data!.login.accessToken,
    user: res.body.data!.login.user,
    refreshCookie,
    rawSetCookies: res.setCookies,
  };
}

describe('Eduzo Homework GraphQL API', () => {
  let instAId: string;
  let instBId: string;
  let classA1Id: string;
  let classA2Id: string;
  let hwA1Id: string;
  let hwA2Id: string;
  let hwB1Id: string;
  let instAQuestionIds: string[];
  let instBQuestionIds: string[];

  beforeAll(async () => {
    await runMigrations(testDbUrl);

    // Reset tables cleanly for deterministic runs
    await db.execute(sql`
      TRUNCATE TABLE
        refresh_tokens,
        attempts,
        homework_questions,
        homework,
        questions,
        users,
        classes,
        institutes
      RESTART IDENTITY CASCADE
    `);

    await seedDatabase(db);

    const [instA] = await db.select().from(institutes).where(eq(institutes.slug, 'northstar-academy'));
    const [instB] = await db.select().from(institutes).where(eq(institutes.slug, 'riverbend-school'));
    instAId = instA.id;
    instBId = instB.id;

    const aClasses = await db
      .select()
      .from(classes)
      .where(eq(classes.instituteId, instAId))
      .orderBy(asc(classes.name));
    const bClasses = await db
      .select()
      .from(classes)
      .where(eq(classes.instituteId, instBId))
      .orderBy(asc(classes.name));

    classA1Id = aClasses[0].id;
    classA2Id = aClasses[1].id;

    const [hwA1] = await db
      .select()
      .from(homework)
      .where(eq(homework.classId, classA1Id))
      .limit(1);
    const [hwA2] = await db
      .select()
      .from(homework)
      .where(eq(homework.classId, classA2Id))
      .limit(1);
    const [hwB1] = await db
      .select()
      .from(homework)
      .where(eq(homework.classId, bClasses[0].id))
      .limit(1);

    hwA1Id = hwA1.id;
    hwA2Id = hwA2.id;
    hwB1Id = hwB1.id;

    instAQuestionIds = (
      await db.select({ id: questions.id }).from(questions).where(eq(questions.instituteId, instAId))
    ).map((q) => q.id);

    instBQuestionIds = (
      await db.select({ id: questions.id }).from(questions).where(eq(questions.instituteId, instBId))
    ).map((q) => q.id);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('logs in with valid credentials and sets an HttpOnly refresh cookie', async () => {
    const session = await loginAs('teacher1@northstar.edu');
    expect(session.token).toBeTruthy();
    expect(session.user.role).toBe('teacher');
    expect(session.refreshCookie).toBeTruthy();
    expect(session.rawSetCookies.some((c) => c.includes('HttpOnly'))).toBe(true);
  });

  it('rejects login with an invalid password', async () => {
    const res = await execGraphQL(
      `mutation Login($email: String!, $password: String!) {
        login(email: $email, password: $password) { accessToken }
      }`,
      { email: 'teacher1@northstar.edu', password: 'WrongPassword!' },
    );
    expect(res.body.errors?.[0].extensions?.code).toBe('UNAUTHENTICATED');
  });

  it('rotates refresh tokens and revokes the token family on replay', async () => {
    const session = await loginAs('admin@northstar.edu');
    expect(session.refreshCookie).toBeTruthy();

    const refreshQuery = `mutation { refreshToken { accessToken user { email } } }`;

    // First rotation succeeds
    const rotated1 = await execGraphQL<{ refreshToken: { accessToken: string } }>(
      refreshQuery,
      undefined,
      { cookie: session.refreshCookie },
    );
    expect(rotated1.body.errors).toBeUndefined();
    const cookie2 = extractRefreshCookie(rotated1.setCookies);
    expect(cookie2).toBeTruthy();
    expect(cookie2).not.toBe(session.refreshCookie);

    // Replaying the old (already rotated) cookie must fail and revoke the family
    const replay = await execGraphQL(refreshQuery, undefined, { cookie: session.refreshCookie });
    expect(replay.body.errors?.[0].extensions?.code).toBe('UNAUTHENTICATED');

    // Subsequent refresh using the newer cookie in the same family must also fail
    const afterReplay = await execGraphQL(refreshQuery, undefined, { cookie: cookie2 });
    expect(afterReplay.body.errors?.[0].extensions?.code).toBe('UNAUTHENTICATED');
  });

  it('prevents a teacher from Institute A from reading Institute B homework results', async () => {
    const teacherA = await loginAs('teacher1@northstar.edu');

    const res = await execGraphQL(
      `query Results($homeworkId: ID!) {
        homeworkResults(homeworkId: $homeworkId) {
          items { studentId scorePercent status }
        }
      }`,
      { homeworkId: hwB1Id },
      { accessToken: teacherA.token },
    );

    expect(res.body.data).toBeNull();
    expect(res.body.errors?.[0].extensions?.code).toBe('FORBIDDEN');

    // Also verify the CSV export endpoint enforces the exact same cross-tenant check
    const csvRes = await handleRequest(
      new Request(`http://localhost:4000/api/homework/${hwB1Id}/results.csv`, {
        headers: { Authorization: `Bearer ${teacherA.token}` },
      }),
    );
    expect(csvRes.status).toBe(403);
  });

  it('prevents a teacher from accessing or creating homework for another teacher class in the same institute', async () => {
    const teacherA1 = await loginAs('teacher1@northstar.edu');

    const resultsRes = await execGraphQL(
      `query Results($homeworkId: ID!) {
        homeworkResults(homeworkId: $homeworkId) {
          items { studentId }
        }
      }`,
      { homeworkId: hwA2Id },
      { accessToken: teacherA1.token },
    );
    expect(resultsRes.body.errors?.[0].extensions?.code).toBe('FORBIDDEN');

    const createRes = await execGraphQL(
      `mutation CreateHW($classId: ID!, $title: String!, $dueAt: String!, $questionIds: [ID!]!) {
        createHomework(classId: $classId, title: $title, dueAt: $dueAt, questionIds: $questionIds) {
          id
        }
      }`,
      {
        classId: classA2Id,
        title: 'Unauthorized Assignment',
        dueAt: new Date(Date.now() + 86400000).toISOString(),
        questionIds: instAQuestionIds.slice(0, 2),
      },
      { accessToken: teacherA1.token },
    );
    expect(createRes.body.errors?.[0].extensions?.code).toBe('FORBIDDEN');
  });

  it('prevents creating homework using questions from another institute', async () => {
    const teacherA1 = await loginAs('teacher1@northstar.edu');

    const res = await execGraphQL(
      `mutation CreateHW($classId: ID!, $title: String!, $dueAt: String!, $questionIds: [ID!]!) {
        createHomework(classId: $classId, title: $title, dueAt: $dueAt, questionIds: $questionIds) {
          id
        }
      }`,
      {
        classId: classA1Id,
        title: 'Cross-Institute Questions',
        dueAt: new Date(Date.now() + 86400000).toISOString(),
        questionIds: [instAQuestionIds[0], instBQuestionIds[0]],
      },
      { accessToken: teacherA1.token },
    );

    expect(res.body.errors?.[0].extensions?.code).toBe('FORBIDDEN');
  });

  it('allows an admin to read all classes in their own institute but not another institute', async () => {
    const adminA = await loginAs('admin@northstar.edu');

    const ownClass1 = await execGraphQL<{ homeworkResults: { totalCount: number } }>(
      `query Results($homeworkId: ID!) {
        homeworkResults(homeworkId: $homeworkId) { totalCount }
      }`,
      { homeworkId: hwA1Id },
      { accessToken: adminA.token },
    );
    expect(ownClass1.body.errors).toBeUndefined();
    expect(ownClass1.body.data?.homeworkResults.totalCount).toBe(5);

    const ownClass2 = await execGraphQL<{ homeworkResults: { totalCount: number } }>(
      `query Results($homeworkId: ID!) {
        homeworkResults(homeworkId: $homeworkId) { totalCount }
      }`,
      { homeworkId: hwA2Id },
      { accessToken: adminA.token },
    );
    expect(ownClass2.body.errors).toBeUndefined();
    expect(ownClass2.body.data?.homeworkResults.totalCount).toBe(5);

    const otherInst = await execGraphQL(
      `query Results($homeworkId: ID!) {
        homeworkResults(homeworkId: $homeworkId) { totalCount }
      }`,
      { homeworkId: hwB1Id },
      { accessToken: adminA.token },
    );
    expect(otherInst.body.errors?.[0].extensions?.code).toBe('FORBIDDEN');
  });

  it('blocks students from creating homework or submitting attempts for another class', async () => {
    const student = await loginAs('student1.1@northstar.edu');

    const createRes = await execGraphQL(
      `mutation CreateHW($classId: ID!, $title: String!, $dueAt: String!, $questionIds: [ID!]!) {
        createHomework(classId: $classId, title: $title, dueAt: $dueAt, questionIds: $questionIds) {
          id
        }
      }`,
      {
        classId: classA1Id,
        title: 'Hack',
        dueAt: new Date(Date.now() + 86400000).toISOString(),
        questionIds: [instAQuestionIds[0]],
      },
      { accessToken: student.token },
    );
    expect(createRes.body.errors?.[0].extensions?.code).toBe('FORBIDDEN');

    const [otherHwQuestion] = await db
      .select({ questionId: homeworkQuestions.questionId })
      .from(homeworkQuestions)
      .where(eq(homeworkQuestions.homeworkId, hwA2Id))
      .limit(1);

    const attemptRes = await execGraphQL(
      `mutation Submit($homeworkId: ID!, $questionId: ID!, $correct: Boolean!) {
        submitAttempt(homeworkId: $homeworkId, questionId: $questionId, correct: $correct) {
          id
        }
      }`,
      { homeworkId: hwA2Id, questionId: otherHwQuestion.questionId, correct: true },
      { accessToken: student.token },
    );
    expect(attemptRes.body.errors?.[0].extensions?.code).toBe('FORBIDDEN');
  });

  it('runs full homework lifecycle: create, myHomework ordering/status, single locked attempt, scoring, and pagination', async () => {
    const teacherA1 = await loginAs('teacher1@northstar.edu');
    const student4 = await loginAs('student1.4@northstar.edu');

    // Verify seeded student has overdue + not_started items in newest-first order
    const myHwBefore = await execGraphQL<{
      myHomework: {
        items: Array<{ id: string; status: string; createdAt: string }>;
        totalCount: number;
        hasNextPage: boolean;
      };
    }>(
      `query MyHW {
        myHomework(page: 1, pageSize: 1) {
          items { id status createdAt }
          totalCount
          hasNextPage
        }
      }`,
      undefined,
      { accessToken: student4.token },
    );
    expect(myHwBefore.body.errors).toBeUndefined();
    expect(myHwBefore.body.data!.myHomework.totalCount).toBeGreaterThanOrEqual(2);
    expect(myHwBefore.body.data!.myHomework.hasNextPage).toBe(true);

    // Create a brand new 2-question homework for Class A1
    const q1 = instAQuestionIds[0];
    const q2 = instAQuestionIds[1];
    const created = await execGraphQL<{ createHomework: { id: string } }>(
      `mutation CreateHW($classId: ID!, $title: String!, $dueAt: String!, $questionIds: [ID!]!) {
        createHomework(classId: $classId, title: $title, dueAt: $dueAt, questionIds: $questionIds) {
          id
        }
      }`,
      {
        classId: classA1Id,
        title: 'Integration Test Quiz',
        dueAt: new Date(Date.now() + 86400000).toISOString(),
        questionIds: [q1, q2],
      },
      { accessToken: teacherA1.token },
    );
    expect(created.body.errors).toBeUndefined();
    const newHwId = created.body.data!.createHomework.id;

    // Submit 1 correct, 1 incorrect
    const att1 = await execGraphQL<{
      submitAttempt: { scorePercent: number; homeworkStatus: string; answeredCount: number };
    }>(
      `mutation Submit($homeworkId: ID!, $questionId: ID!, $correct: Boolean!) {
        submitAttempt(homeworkId: $homeworkId, questionId: $questionId, correct: $correct) {
          scorePercent homeworkStatus answeredCount
        }
      }`,
      { homeworkId: newHwId, questionId: q1, correct: true },
      { accessToken: student4.token },
    );
    expect(att1.body.errors).toBeUndefined();
    expect(att1.body.data!.submitAttempt.scorePercent).toBe(50);
    expect(att1.body.data!.submitAttempt.homeworkStatus).toBe('NOT_STARTED');

    // Re-attempt on the same question must be rejected (anti-cheat lock)
    const duplicate = await execGraphQL(
      `mutation Submit($homeworkId: ID!, $questionId: ID!, $correct: Boolean!) {
        submitAttempt(homeworkId: $homeworkId, questionId: $questionId, correct: $correct) { id }
      }`,
      { homeworkId: newHwId, questionId: q1, correct: false },
      { accessToken: student4.token },
    );
    expect(duplicate.body.errors?.[0].extensions?.code).toBe('CONFLICT');

    // Answer the second question to complete homework
    const att2 = await execGraphQL<{
      submitAttempt: { scorePercent: number; homeworkStatus: string; answeredCount: number };
    }>(
      `mutation Submit($homeworkId: ID!, $questionId: ID!, $correct: Boolean!) {
        submitAttempt(homeworkId: $homeworkId, questionId: $questionId, correct: $correct) {
          scorePercent homeworkStatus answeredCount
        }
      }`,
      { homeworkId: newHwId, questionId: q2, correct: false },
      { accessToken: student4.token },
    );
    expect(att2.body.data!.submitAttempt.homeworkStatus).toBe('DONE');
    expect(att2.body.data!.submitAttempt.scorePercent).toBe(50);

    // Check teacher sees student4 as DONE with 50% and pagination works
    const results = await execGraphQL<{
      homeworkResults: {
        items: Array<{
          studentId: string;
          questionsAnswered: number;
          scorePercent: number;
          status: string;
        }>;
        totalCount: number;
      };
    }>(
      `query Results($homeworkId: ID!) {
        homeworkResults(homeworkId: $homeworkId, page: 1, pageSize: 10) {
          totalCount
          items { studentId questionsAnswered scorePercent status }
        }
      }`,
      { homeworkId: newHwId },
      { accessToken: teacherA1.token },
    );
    expect(results.body.data!.homeworkResults.totalCount).toBe(5);
    const [student4Db] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, 'student1.4@northstar.edu'));
    const row = results.body.data!.homeworkResults.items.find(
      (i) => i.studentId === student4Db.id,
    );
    expect(row).toMatchObject({
      questionsAnswered: 2,
      scorePercent: 50,
      status: 'DONE',
    });

    // Check newest-first ordering puts the newly created homework first
    const myHwAfter = await execGraphQL<{
      myHomework: { items: Array<{ id: string; status: string }> };
    }>(
      `query MyHW {
        myHomework(page: 1, pageSize: 2) {
          items { id status }
        }
      }`,
      undefined,
      { accessToken: student4.token },
    );
    expect(myHwAfter.body.data!.myHomework.items[0]).toMatchObject({
      id: newHwId,
      status: 'DONE',
    });

    // Check CSV export works for authorized teacher
    const csvRes = await handleRequest(
      new Request(`http://localhost:4000/api/homework/${newHwId}/results.csv`, {
        headers: { Authorization: `Bearer ${teacherA1.token}` },
      }),
    );
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get('content-type')).toContain('text/csv');
    const csvText = await csvRes.text();
    expect(csvText).toContain('Student Name,Email,Questions Answered,Total Questions,Correct Answers,Score %,Status');
    expect(csvText).toContain('student1.4@northstar.edu');
  });
});
