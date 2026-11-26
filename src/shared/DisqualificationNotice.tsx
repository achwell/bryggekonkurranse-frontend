import { t } from "@/i18n/messages"
import { FC } from "react";

interface Props {
  comment: string
}
export const DisqualificationNotice: FC<Props> = ({ comment }) => (
  <p className="error whitespace-pre-wrap">
    {t("disqualified")}: {comment}
  </p>
)
