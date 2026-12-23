import { and, asc, count, eq } from 'drizzle-orm';
import type { Database } from '../db/index.js';
import { classes, users } from '../db/schema.js';
import type { AccessTokenPayload } from '../auth/jwt.js';
import {
  buildPage,
  normalizePagination,
  type PageResult,
  type PaginationInput,
} from '../graphql/pagination.js';
import { forbidden } from './errors.js';

export interface ClassSummary {
  id: string;
  name: string;
  instituteId: string;
  teacherId: string;
  teacherName: string;
  studentCount: number;
}

export async function listClasses(
  db: Database,
  actor: AccessTokenPayload,
  paginationInput: PaginationInput,
): Promise<PageResult<ClassSummary>> {
  if (actor.role !== 'teacher' && actor.role !== 'admin') {
    throw forbidden('Only teachers and admins can list classes');
  }

  const pagination = normalizePagination(paginationInput, 20, 50);

  const condition =
    actor.role === 'teacher'
      ? and(eq(classes.instituteId, actor.instituteId), eq(classes.teacherId, actor.sub))
      : eq(classes.instituteId, actor.instituteId);

  const [{ total }] = await db.select({ total: count() }).from(classes).where(condition);

  const rows = await db
    .select({
      id: classes.id,
      name: classes.name,
      instituteId: classes.instituteId,
      teacherId: classes.teacherId,
      teacherName: users.name,
    })
    .from(classes)
    .innerJoin(users, eq(classes.teacherId, users.id))
    .where(condition)
    .orderBy(asc(classes.name))
    .limit(pagination.pageSize)
    .offset(pagination.offset);

  const items: ClassSummary[] = [];
  for (const row of rows) {
    const [{ studentCount }] = await db
      .select({ studentCount: count() })
      .from(users)
      .where(and(eq(users.classId, row.id), eq(users.role, 'student')));

    items.push({
      ...row,
      studentCount,
    });
  }

  return buildPage(items, total, pagination);
}
