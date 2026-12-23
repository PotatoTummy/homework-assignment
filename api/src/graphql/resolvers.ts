import {
  buildClearRefreshCookieHeader,
  buildRefreshCookieHeader,
} from '../auth/cookies.js';
import {
  getSafeUserById,
  loginUser,
  logoutSession,
  refreshSession,
} from '../services/auth.service.js';
import { listClasses } from '../services/class.service.js';
import {
  createHomework,
  getHomeworkDetail,
  getHomeworkResults,
  listHomeworkForStaff,
  listMyHomework,
  submitAttempt,
} from '../services/homework.service.js';
import { listQuestions } from '../services/question.service.js';
import { toGraphQLError, unauthorized } from '../services/errors.js';
import type { GraphQLContext } from './context.js';

function requireAuth(ctx: GraphQLContext) {
  if (!ctx.user) {
    throw unauthorized();
  }
  return ctx.user;
}

function wrapResolver<TArgs, TResult>(
  fn: (parent: unknown, args: TArgs, ctx: GraphQLContext) => Promise<TResult>,
) {
  return async (parent: unknown, args: TArgs, ctx: GraphQLContext): Promise<TResult> => {
    try {
      return await fn(parent, args, ctx);
    } catch (err) {
      throw toGraphQLError(err);
    }
  };
}

export const resolvers = {
  Query: {
    me: wrapResolver(async (_parent, _args, ctx) => {
      const actor = requireAuth(ctx);
      const user = await getSafeUserById(ctx.db, actor.sub);
      if (!user) throw unauthorized('Account no longer exists');
      return user;
    }),

    classes: wrapResolver(async (_parent, args: { page?: number; pageSize?: number }, ctx) => {
      const actor = requireAuth(ctx);
      return listClasses(ctx.db, actor, args);
    }),

    questions: wrapResolver(async (_parent, args: { page?: number; pageSize?: number }, ctx) => {
      const actor = requireAuth(ctx);
      return listQuestions(ctx.db, actor, args);
    }),

    homeworkList: wrapResolver(async (_parent, args: { page?: number; pageSize?: number }, ctx) => {
      const actor = requireAuth(ctx);
      return listHomeworkForStaff(ctx.db, actor, args);
    }),

    homework: wrapResolver(async (_parent, args: { id: string }, ctx) => {
      const actor = requireAuth(ctx);
      return getHomeworkDetail(ctx.db, actor, args.id);
    }),

    myHomework: wrapResolver(async (_parent, args: { page?: number; pageSize?: number }, ctx) => {
      const actor = requireAuth(ctx);
      return listMyHomework(ctx.db, actor, args);
    }),

    homeworkResults: wrapResolver(
      async (
        _parent,
        args: { homeworkId: string; page?: number; pageSize?: number },
        ctx,
      ) => {
        const actor = requireAuth(ctx);
        return getHomeworkResults(ctx.db, actor, args.homeworkId, args);
      },
    ),
  },

  Mutation: {
    login: wrapResolver(
      async (_parent, args: { email: string; password: string }, ctx) => {
        const session = await loginUser(ctx.db, args.email, args.password);
        ctx.setResponseCookie(
          buildRefreshCookieHeader(session.refreshToken, session.refreshMaxAgeSeconds),
        );
        return {
          accessToken: session.accessToken,
          expiresIn: session.expiresIn,
          user: session.user,
        };
      },
    ),

    refreshToken: wrapResolver(async (_parent, _args, ctx) => {
      try {
        const session = await refreshSession(ctx.db, ctx.refreshCookie);
        ctx.setResponseCookie(
          buildRefreshCookieHeader(session.refreshToken, session.refreshMaxAgeSeconds),
        );
        return {
          accessToken: session.accessToken,
          expiresIn: session.expiresIn,
          user: session.user,
        };
      } catch (err) {
        ctx.setResponseCookie(buildClearRefreshCookieHeader());
        throw err;
      }
    }),

    logout: wrapResolver(async (_parent, _args, ctx) => {
      await logoutSession(ctx.db, ctx.refreshCookie);
      ctx.setResponseCookie(buildClearRefreshCookieHeader());
      return true;
    }),

    createHomework: wrapResolver(
      async (
        _parent,
        args: { classId: string; title: string; dueAt: string; questionIds: string[] },
        ctx,
      ) => {
        const actor = requireAuth(ctx);
        return createHomework(ctx.db, actor, args);
      },
    ),

    submitAttempt: wrapResolver(
      async (
        _parent,
        args: { homeworkId: string; questionId: string; correct: boolean },
        ctx,
      ) => {
        const actor = requireAuth(ctx);
        return submitAttempt(ctx.db, actor, args);
      },
    ),
  },
};
