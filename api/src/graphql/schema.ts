import { createSchema } from 'graphql-yoga';
import { typeDefs } from './typeDefs.js';
import { resolvers } from './resolvers.js';
import type { GraphQLContext } from './context.js';

export const schema = createSchema<GraphQLContext>({
  typeDefs,
  resolvers,
});
