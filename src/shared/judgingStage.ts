import type { JudgingRoundWrite } from "@/api/generated"
import { t } from "@/i18n/messages"

export type JudgingStage = JudgingRoundWrite["stage"]

export const stageLabels: Record<JudgingStage, string> = {
  PRELIMINARY: t("preliminaryRound"),
  CATEGORY_FINAL: t("categoryFinal"),
  OVERALL_FINAL: t("overallFinal"),
}
