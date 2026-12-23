import { GRAPHQL_URL } from './env';

export class GraphQLRequestError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'GraphQLRequestError';
  }
}

interface GraphQLResponse<T> {
  data?: T;
  errors?: Array<{
    message: string;
    extensions?: {
      code?: string;
    };
  }>;
}

export async function graphqlRequest<T>(
  query: string,
  variables?: Record<string, unknown>,
  accessToken?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const res = await fetch(GRAPHQL_URL, {
    method: 'POST',
    headers,
    credentials: 'include', // sends/receives httpOnly refresh token cookie
    body: JSON.stringify({ query, variables }),
  });

  let payload: GraphQLResponse<T>;
  try {
    payload = (await res.json()) as GraphQLResponse<T>;
  } catch {
    throw new GraphQLRequestError(`Unexpected response from server (${res.status})`);
  }

  if (payload.errors && payload.errors.length > 0) {
    const first = payload.errors[0];
    throw new GraphQLRequestError(first.message, first.extensions?.code);
  }

  if (!res.ok || !payload.data) {
    throw new GraphQLRequestError(`Request failed (${res.status})`);
  }

  return payload.data;
}
