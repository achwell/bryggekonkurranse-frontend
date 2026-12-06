import { useCompetitionsQuery } from "./competitionsApi"

export const useCompetitionsList = () => {
  const query = useCompetitionsQuery()

  return {
    competitions: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  }
}
