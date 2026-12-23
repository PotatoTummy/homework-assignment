import { GraphQLError } from 'graphql';

export type ErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'BAD_USER_INPUT'
  | 'CONFLICT';

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly httpStatus: number,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function toGraphQLError(err: unknown): GraphQLError {
  if (err instanceof AppError) {
    return new GraphQLError(err.message, {
      extensions: {
        code: err.code,
        http: { status: err.httpStatus },
      },
    });
  }
  if (err instanceof GraphQLError) {
    return err;
  }
  throw err;
}

export const unauthorized = (msg = 'Authentication required') =>
  new AppError('UNAUTHENTICATED', msg, 401);

export const forbidden = (msg = 'You do not have permission to perform this action') =>
  new AppError('FORBIDDEN', msg, 403);

export const notFound = (msg = 'Resource not found') =>
  new AppError('NOT_FOUND', msg, 404);

export const badInput = (msg: string) =>
  new AppError('BAD_USER_INPUT', msg, 400);

export const conflict = (msg: string) =>
  new AppError('CONFLICT', msg, 409);
