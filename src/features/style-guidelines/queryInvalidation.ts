import type { QueryClient } from "@tanstack/react-query"

import { styleGuidelineKeys } from "./styleGuidelinesApi"

export const invalidateStyleVersion = (queryClient: QueryClient, versionId: string) =>
  queryClient.invalidateQueries({
    predicate: ({ queryKey }) =>
      queryKey[0] === styleGuidelineKeys.all[0] && queryKey[1] === "version" && queryKey[3] === versionId,
  })
