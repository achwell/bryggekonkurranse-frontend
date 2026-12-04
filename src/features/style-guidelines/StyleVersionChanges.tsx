import type { BeerStyleData, StyleCategoryData } from "@/api/generated/types.gen";
import { t } from "@/i18n/messages";
import { formatDate } from "@/shared/formatDate";
import { formatStyleCode } from "@/shared/formatStyleCode";
import { type ReactNode, useState } from "react";

import { StyleDescription, type StyleValueRenderer } from "./StyleDetails";
import { changedText, withoutWhitespace } from "./styleTextDiff";

const renderChange =
    (side: "before" | "after"): StyleValueRenderer =>
        (value, other) =>
            changedText(value, other ?? "").map(({ text, changed }, index) =>
                changed ? (
                    <mark
                        key={index}
                        className={
                            side === "before" ? "bg-red-100 text-red-900 line-through" : "bg-green-100 text-green-900 underline"
                        }
                    >
                        {text}
                    </mark>
                ) : (
                    text
                )
            );

const beforeValue = renderChange("before");
const afterValue = renderChange("after");

export const PreviewBlock = ({
                                 title,
                                 children,
                                 initiallyOpen = false,
                                 onOpen
                             }: {
    title: ReactNode
    children: ReactNode
    initiallyOpen?: boolean
    onOpen?: () => void
}) => {
    const [open, setOpen] = useState(initiallyOpen);
    return (
        <details
            className="rounded-lg border border-line-subtle p-2"
            open={open}
            onToggle={(event) => {
                setOpen(event.currentTarget.open);
                if (event.currentTarget.open) {onOpen?.();
}
            }}
        >
            <summary className="cursor-pointer font-semibold">{title}</summary>
            {open && <div className="mt-2 grid gap-2">{children}</div>}
        </details>
    );
};

export const styleList = (category?: StyleCategoryData) =>
    category?.styles.filter((style): style is BeerStyleData => !!style) ?? [];

export const styleTitle = (number: number, style: BeerStyleData) =>
    `${formatStyleCode(number, style.code)} · ${style.name}`;

export const PreviewStyleDescription = ({
                                            style,
                                            other,
                                            renderValue = (value) => value
                                        }: {
    style: BeerStyleData
    other?: BeerStyleData
    renderValue?: StyleValueRenderer
}) => (
    <>
        {style.updated && (
            <p>
                {t("lastUpdated")}{" "}
                <time dateTime={style.updated}>
                    {renderValue(formatDate(style.updated), other?.updated && formatDate(other.updated))}
                </time>
            </p>
        )}
        <StyleDescription style={style} other={other} renderValue={renderValue} />
        {style.entryFields.length > 0 && (
            <div>
                <p className="font-semibold">{t("entryFields")}</p>
                <ul className="list-disc pl-5">
                    {style.entryFields.map((field) => {
                        const prior = other?.entryFields.find(({ id }) => field.id === id);
                        const fieldText = (item: typeof field) =>
                            [
                                item.label,
                                item.type === "TEXT" ? t("freeText") : t("styleFromTheSameCollection"),
                                item.required ? t("required") : ""
                            ]
                                .filter(Boolean)
                                .join(" · ");
                        return <li key={field.id}>{renderValue(fieldText(field), prior && fieldText(prior))}</li>;
                    })}
                </ul>
            </div>
        )}
    </>
);

const comparableJson = (value: unknown) =>
    JSON.stringify(value, (_key, item: unknown) => (typeof item === "string" ? withoutWhitespace(item) : item));

const compareVersions = (previous: StyleCategoryData[], incoming: StyleCategoryData[], positionalCodes: boolean) => {
    // Brewers Association headings have no source codes. A new heading can shift every generated code below it.
    const categoryKey = (category: StyleCategoryData) =>
        positionalCodes ? withoutWhitespace(category.name) : String(category.number);
    const styleKey = (style: BeerStyleData) => (positionalCodes ? withoutWhitespace(style.name) : style.code);
    const comparableStyle = (style?: BeerStyleData) => style && (positionalCodes ? { ...style, code: undefined } : style);
    const before = new Map(previous.map((category) => [categoryKey(category), category]));
    const after = new Map(incoming.map((category) => [categoryKey(category), category]));
    return [...new Set([...after.keys(), ...before.keys()])]
        .flatMap((key) => {
            const oldCategory = before.get(key);
            const newCategory = after.get(key);
            const category = newCategory ?? oldCategory;
            if (!category) {return [];
}
            const oldStyles = new Map(styleList(oldCategory).map((style) => [styleKey(style), style]));
            const newStyles = new Map(styleList(newCategory).map((style) => [styleKey(style), style]));
            const styles = [...new Set([...newStyles.keys(), ...oldStyles.keys()])].flatMap((styleId) => {
                const oldStyle = oldStyles.get(styleId);
                const newStyle = newStyles.get(styleId);
                const style = newStyle ?? oldStyle;
                if (!style || comparableJson(comparableStyle(oldStyle)) === comparableJson(comparableStyle(newStyle))) {return [];
}
                const change = newStyle ? (oldStyle ? "styleImportChanged" : "styleImportAdded") : "styleImportRemoved";
                return [{ styleId, style, oldStyle, newStyle, change } as const];
            });
            const renamed =
                oldCategory && newCategory && withoutWhitespace(oldCategory.name) !== withoutWhitespace(newCategory.name);
            if (oldCategory && newCategory && !renamed && !styles.length) {return [];
}
            const change = newCategory ? (oldCategory ? "styleImportChanged" : "styleImportAdded") : "styleImportRemoved";
            return [{ key, category, oldCategory, newCategory, styles, change } as const];
        })
        .sort((a, b) => a.category.number - b.category.number);
};

export const StyleVersionChanges = ({
                                        before,
                                        after,
                                        positionalCodes,
                                        beforeLabel = t("styleImportBefore"),
                                        afterLabel = t("styleImportAfter")
                                    }: {
    before: StyleCategoryData[]
    after: StyleCategoryData[]
    positionalCodes: boolean
    beforeLabel?: string
    afterLabel?: string
}) => {
    const changes = compareVersions(before, after, positionalCodes);
    if (!changes.length) {return <p>{t("styleImportNoChanges")}</p>;
}

    return changes.map(({ key, category, oldCategory, newCategory, styles, change }) => (
        <PreviewBlock key={key} title={`${category.number}. ${category.name} · ${t(change)}`}>
            {oldCategory && newCategory && withoutWhitespace(oldCategory.name) !== withoutWhitespace(newCategory.name) && (
                <p>
                    {beforeValue(oldCategory.name, newCategory.name)} → {afterValue(newCategory.name, oldCategory.name)}
                </p>
            )}
            {styles.map(({ styleId, style, oldStyle, newStyle, change }) => (
                <PreviewBlock key={styleId} title={`${styleTitle(category.number, style)} · ${t(change)}`}>
                    <div className="grid items-start gap-3 sm:grid-cols-2">
                        <section className="grid min-w-0 gap-2 wrap-anywhere rounded-md bg-surface-subtle p-3">
                            <h4 className="font-semibold">
                                {beforeLabel}
                                {oldStyle && <> · {beforeValue(oldStyle.name, newStyle?.name)}</>}
                            </h4>
                            {oldStyle ? (
                                <PreviewStyleDescription style={oldStyle} other={newStyle} renderValue={beforeValue} />
                            ) : (
                                 <p>–</p>
                             )}
                        </section>
                        <section className="grid min-w-0 gap-2 wrap-anywhere rounded-md bg-surface-subtle p-3">
                            <h4 className="font-semibold">
                                {afterLabel}
                                {newStyle && <> · {afterValue(newStyle.name, oldStyle?.name)}</>}
                            </h4>
                            {newStyle ? (
                                <PreviewStyleDescription style={newStyle} other={oldStyle} renderValue={afterValue} />
                            ) : (
                                 <p>–</p>
                             )}
                        </section>
                    </div>
                </PreviewBlock>
            ))}
        </PreviewBlock>
    ))
}
