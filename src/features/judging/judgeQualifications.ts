import type { JudgeQualification } from "@/api/generated"
import { t } from "@/i18n/messages"

export const qualificationLabels: Record<JudgeQualification, string> = {
  NORBRYGG: t("norbrygg"),
  BJCP: t("bjcp"),
  SHBF: t("shbf"),
  OTHER: t("other"),
  NOT_CERTIFIED: t("notCertified"),
}
