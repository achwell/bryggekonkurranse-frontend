import type { CompetitionDetails, Profile } from "@/types"

export const useCompetitionAccess = (profile: Profile) => {
  const isAdmin = profile.roles.includes("ADMIN")
  const isOrganizer = profile.roles.includes("ORGANIZER")

  const canManage = (competition: CompetitionDetails) =>
    isAdmin ||
    (isOrganizer &&
      (competition.organizerId === profile.id || competition.coOrganizerIds.includes(profile.id)))

  const canManageOrganizers = (competition: CompetitionDetails) =>
    isAdmin || (isOrganizer && competition.organizerId === profile.id)

  return { canCreate: isAdmin || isOrganizer, canManage, canManageOrganizers }
}
