import { asc, count, eq } from 'drizzle-orm';
import type { Database } from '../db/index.js';
import { questions } from '../db/schema.js';
import type { AccessTokenPayload } from '../auth/jwt.js';
import {
  buildPage,
  normalizePagination,
  type PageResult,
  type PaginationInput,
} from '../graphql/pagination.js';
import { forbidden } from './errors.js';

export interface QuestionSummary {
  id: string;
  subject: string;
  prompt: string;
  choices: string[];
}

export async function listQuestions(
  db: Database,
  actor: AccessTokenPayload,
  paginationInput: PaginationInput,
): Promise<PageResult<QuestionSummary>> {
  if (actor.role !== 'teacher' && actor.role !== 'admin') {
    throw forbidden('Only teachers and admins can browse the question bank');
  }

  const pagination = normalizePagination(paginationInput, 20, 50);
  const condition = eq(questions.instituteId, actor.instituteId);

  const [{ total }] = await db.select({ total: count() }).from(questions).where(condition);

  const rows = await db
    .select({
      id: questions.id,
      subject: questions.subject,
      prompt: questions.prompt,
      choices: questions.choices,
    })
    .from(questions)
    .where(condition)
    .orderBy(asc(questions.subject), asc(questions.prompt))
    .limit(pagination.pageSize)
    .offset(pagination.offset);

  return buildPage(rows, total, pagination);
}
