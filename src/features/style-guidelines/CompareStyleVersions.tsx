import type { StyleGuidelineDetails } from "@/api/generated/types.gen";
import { t } from "@/i18n/messages";
import { secondaryButton } from "@/shared/buttonStyles";
import { inputBox } from "@/shared/forms/EditDialog";
import { LoadError } from "@/shared/LoadError";
import { skipToken } from "@reduxjs/toolkit/query";
import { useSearchParams } from "react-router";

import { styleGuidelinesApi } from "./styleGuidelinesApi";
import { PreviewBlock, StyleVersionChanges } from "./StyleVersionChanges";

const VersionSelectors = ({
                              guideline,
                              before,
                              after,
                              setSelection
                          }: {
    guideline: StyleGuidelineDetails
    before: string
    after: string
    setSelection: (selection: {before: string; after: string}) => void
}) => {
    const { versions } = guideline;
    const valid = before !== after;
    const previous = styleGuidelinesApi.useStyleVersionQuery(
        valid ? { guidelineId: guideline.id, versionId: before } : skipToken
    );
    const current = styleGuidelinesApi.useStyleVersionQuery(
        valid ? { guidelineId: guideline.id, versionId: after } : skipToken
    );
    const options = versions.map((version) => (
        <option key={version.id} value={version.id}>
            {version.label}
            {version.isDefault ? t("default") : ""}
        </option>
    ));

    return (
        <div className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
                <label>
                    {t("styleCompareFrom")}
                    <select
                        className={inputBox}
                        value={before}
                        onChange={(event) => setSelection({ before: event.target.value, after })}
                    >
                        {options}
                    </select>
                </label>
                <label>
                    {t("styleCompareTo")}
                    <select
                        className={inputBox}
                        value={after}
                        onChange={(event) => setSelection({ before, after: event.target.value })}
                    >
                        {options}
                    </select>
                </label>
            </div>
            <button
                type="button"
                className={`${secondaryButton} justify-self-start`}
                disabled={!valid}
                onClick={() => setSelection({ before: after, after: before })}
            >
                {t("styleCompareSwap")}
            </button>
            {!valid ? (
                <p>{t("styleCompareChooseDifferent")}</p>
            ) : previous.isError || current.isError ? (
                <LoadError
                    retry={() => {
                        if (previous.isError) {void previous.refetch();
}
                        if (current.isError) {void current.refetch();
}
                    }}
                >
                    {t("couldNotLoadTheVersion")}
                </LoadError>
            ) : previous.currentData && current.currentData ? (
                <StyleVersionChanges
                    before={previous.currentData.version.categories}
                    after={current.currentData.version.categories}
                    positionalCodes={guideline.name === "Brewers Association"}
                    beforeLabel={t("styleCompareFrom")}
                    afterLabel={t("styleCompareTo")}
                />
            ) : (
                    <output>{t("loadingVersion")}</output>
                )}
        </div>
    );
};

export const CompareStyleVersions = ({
                                         guideline,
                                         selectedVersionId
                                     }: {
    guideline: StyleGuidelineDetails
    selectedVersionId?: string
}) => {
    const [params, setParams] = useSearchParams();
    const { versions } = guideline;
    const fromParam = params.get("fra");
    const toParam = params.get("til");
    const validFrom = versions.some(({ id }) => id === fromParam);
    const validTo = versions.some(({ id }) => id === toParam);
    const after = validTo && toParam ? toParam : (selectedVersionId ?? versions[0].id);
    const before = validFrom && fromParam ? fromParam : versions[0].id === after ? versions[1].id : versions[0].id;
    const linked = validFrom || validTo;
    const setSelection = ({ before, after }: {before: string; after: string}) => {
        if (params.get("samling") === guideline.id && fromParam === before && toParam === after) {return;
}
        const next = new URLSearchParams(params);
        next.set("samling", guideline.id);
        next.set("fra", before);
        next.set("til", after);
        setParams(next, { preventScrollReset: true });
    };

    return (
        <PreviewBlock
            title={t("compareStyleVersions")}
            initiallyOpen={linked}
            onOpen={() => {
                if (!linked) {setSelection({ before, after });
}
            }}
        >
            <VersionSelectors guideline={guideline} before={before} after={after} setSelection={setSelection} />
        </PreviewBlock>
    )
}
