import type { Role } from "@/api/generated"
import { t } from "@/i18n/messages"

export const roleLabels: Record<Role, string> = {
  ADMIN: t("administrator"),
  ORGANIZER: t("competitionOrganizer"),
  BREWER: t("brewer"),
  JUDGE: t("judge"),
}
