import { t } from "@/i18n/messages"
import type { Role } from "@/types"

export const roleLabels: Record<Role, string> = {
  ADMIN: t("administrator"),
  ORGANIZER: t("competitionOrganizer"),
  BREWER: t("brewer"),
  JUDGE: t("judge"),
}
