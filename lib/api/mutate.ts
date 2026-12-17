import { z } from "zod";

import type { MutationSpace } from "@/lib/db/mutations";

import { type ApiContext, apiHandler } from "./handler";
import { apiSpace, spaceQuery } from "./space";

// Write endpoints take a JSON object; the shared cores in lib/db/mutations.ts
// validate it against their own Zod schemas (so the web, chat and API agree),
// and a bad field comes back as a 400 envelope. Ids in the URL win over the body.
export const jsonBody = z.record(z.string(), z.unknown());
export type JsonBody = z.output<typeof jsonBody>;

type MutateContext = {
  space: MutationSpace;
  body: JsonBody;
  params: Record<string, string>;
  ctx: ApiContext<z.output<typeof spaceQuery>, JsonBody>;
};

export function mutationRoute<T>(run: (c: MutateContext) => Promise<T>) {
  return apiHandler({
    query: spaceQuery,
    body: jsonBody,
    handler: async (ctx) => {
      const space = await apiSpace(ctx.user, ctx.query.teamId);
      return run({ space, body: ctx.body, params: ctx.params, ctx });
    },
  });
}

// Same, for endpoints with no body (DELETE).
export function deleteRoute<T>(run: (c: { space: MutationSpace; params: Record<string, string> }) => Promise<T>) {
  return apiHandler({
    query: spaceQuery,
    handler: async ({ user, query, params }) => run({ space: await apiSpace(user, query.teamId), params }),
  });
}
