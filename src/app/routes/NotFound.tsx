import { t } from "@/i18n/messages";

import { StatusPage } from "./StatusPage";

export const NotFound = () => <StatusPage title={t("notFoundPageTitle")} message={t("notFoundPageMessage")} />;
