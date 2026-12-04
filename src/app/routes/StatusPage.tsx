import { paths } from "@/app/paths";
import { t } from "@/i18n/messages";
import { secondaryButton } from "@/shared/buttonStyles";
import { Link } from "react-router";

export const StatusPage = ({ title, message }: {title: string; message: string}) => (
    <>
        <h1>{title}</h1>
        <p className="mb-4">{message}</p>
        <Link to={paths.home} className={secondaryButton}>
            {t("backToHome")}
        </Link>
    </>
);
