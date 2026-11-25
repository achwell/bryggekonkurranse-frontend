import { useState } from "react"
import { useDispatch } from "react-redux"

import { AuthRequestError } from "@/api/client"
import type { StyleCategoryData } from "@/api/generated"
import { t } from "@/i18n/messages"
import { EditDialog, InputError, nameValue, secondaryButton, textValue } from "@/shared/forms/EditDialog"
import { FieldLabel } from "@/shared/forms/FieldLabel"

import { StyleDetails } from "./StyleDetails"
import { readStyle, StyleFieldsForm } from "./StyleFieldsForm"
import type { VersionSnapshot } from "./styleGuidelinesApi"
import { styleKey, StyleTable, type StyleRow } from "./StyleTable"
import { needsVersionRefresh, saveVersion, versionInvalidation, withoutStyle } from "./versionChanges"

type Change =
  | { kind: "category"; category?: StyleCategoryData }
  | { kind: "style"; row?: StyleRow }
  | { kind: "deleteCategory"; category: StyleCategoryData }
  | { kind: "deleteStyle"; row: StyleRow }

type VersionStylesProps = {
  guidelineId: string
  snapshot: VersionSnapshot
  isAdmin: boolean
  selected: string
  onSelection: (key: string) => void
  onSaved: (message: string) => void
  refreshSession: () => Promise<void>
}

export const VersionStyles = ({
  guidelineId,
  snapshot,
  isAdmin,
  selected,
  onSelection,
  onSaved,
  refreshSession,
}: VersionStylesProps) => {
  const [categoryFilter, setCategoryFilter] = useState("")
  const [edit, setEdit] = useState<{ change: Change; snapshot: VersionSnapshot }>()
  const dispatch = useDispatch()
  const { version } = snapshot
  const category = version.categories.find((item) => String(item.number) === categoryFilter)
  const selectedRow = version.categories
    .flatMap((item) =>
      item.styles.map((style) => ({
        key: styleKey(item.number, style.code),
        categoryNumber: item.number,
        categoryName: item.name,
        style,
      })),
    )
    .find((row) => row.key === selected)

  const open = (change: Change) => setEdit({ change, snapshot })
  const close = () => setEdit(undefined)

  const apply = async (
    base: VersionSnapshot,
    categories: StyleCategoryData[],
    message: string,
    selection = selected,
  ) => {
    try {
      await saveVersion(guidelineId, base, { label: base.version.label, categories })
    } catch (failure) {
      if (failure instanceof AuthRequestError && (failure.status === 401 || failure.status === 403)) {
        await refreshSession().catch(() => {})
      }
      if (needsVersionRefresh(failure)) dispatch(versionInvalidation(base.version.id))
      throw failure
    }
    dispatch(versionInvalidation(base.version.id))
    onSelection(selection)
    onSaved(message)
  }

  const renderEditor = () => {
    if (!isAdmin || !edit) return null
    const { change, snapshot: base } = edit
    const entries = base.version.categories
    switch (change.kind) {
      case "category": {
        const original = change.category
        return (
          <EditDialog
            title={original ? t("editCategory") : t("createCategory")}
            onClose={close}
            onSubmit={async (data) => {
              const number = Number(textValue(data, "number"))
              const name = nameValue(data, "name")
              if (entries.some((item) => item.number === number && item.number !== original?.number)) {
                throw new InputError(t("theCategoryNumberIsAlreadyUsedInThisVersion"))
              }
              const value = { number, name, styles: original?.styles ?? [] }
              const categories = original
                ? entries.map((item) => (item.number === original.number ? value : item))
                : [...entries, value]
              const selection =
                selectedRow && selectedRow.categoryNumber === original?.number
                  ? styleKey(number, selectedRow.style.code)
                  : selected
              await apply(base, categories, original ? t("categoryUpdated") : t("categoryCreated"), selection)
              setCategoryFilter(String(number))
            }}
          >
            <label>
              <FieldLabel required>{t("categoryNumber")}</FieldLabel>{" "}
              <input
                name="number"
                type="number"
                min="1"
                max="2147483647"
                step="1"
                required
                defaultValue={original?.number}
              />
            </label>
            <label>
              <FieldLabel required>{t("categoryName")}</FieldLabel>{" "}
              <input name="name" maxLength={160} required defaultValue={original?.name} />
            </label>
          </EditDialog>
        )
      }
      case "deleteCategory": {
        const target = change.category
        return (
          <EditDialog
            title={t("deleteCategory")}
            submitLabel={t("deleteCategory")}
            destructive
            onClose={close}
            onSubmit={async () => {
              await apply(
                base,
                entries.filter((item) => item.number !== target.number),
                t("categoryDeleted"),
                selectedRow?.categoryNumber === target.number ? "" : selected,
              )
              setCategoryFilter("")
            }}
          >
            <p>
              {t("delete")} <strong>{target.name}</strong> {t("andAllStylesInTheCategoryFromThisVersion")}
            </p>
          </EditDialog>
        )
      }
      case "style": {
        const original = change.row
        return (
          <EditDialog
            title={original ? t("editStyle") : t("createStyle")}
            onClose={close}
            onSubmit={async (data) => {
              const target = Number(textValue(data, "category"))
              const style = readStyle(data)
              const remaining = entries.map((item) =>
                original?.categoryNumber === item.number ? withoutStyle(item, original.style.code) : item,
              )
              const targetCategory = remaining.find((item) => item.number === target)
              if (!targetCategory) throw new InputError(t("selectACategory"))
              if (targetCategory.styles.some((item) => item.code === style.code)) {
                throw new InputError(t("theStyleCodeIsAlreadyUsedInThisCategory"))
              }
              const categories = remaining.map((item) =>
                item.number === target ? { ...item, styles: [...item.styles, style] } : item,
              )
              await apply(
                base,
                categories,
                original ? t("styleUpdated") : t("styleCreated"),
                styleKey(target, style.code),
              )
              if (categoryFilter) setCategoryFilter(String(target))
            }}
          >
            <StyleFieldsForm
              categories={entries}
              categoryNumber={original?.categoryNumber ?? category?.number}
              style={original?.style}
            />
          </EditDialog>
        )
      }
      case "deleteStyle": {
        const { row } = change
        return (
          <EditDialog
            title={t("deleteStyle")}
            submitLabel={t("deleteStyle")}
            destructive
            onClose={close}
            onSubmit={() =>
              apply(
                base,
                entries.map((item) => (item.number === row.categoryNumber ? withoutStyle(item, row.style.code) : item)),
                t("styleDeleted"),
                selected === row.key ? "" : selected,
              )
            }
          >
            <p>
              {t("delete")} <strong>{row.style.name}</strong> {t("fromThisVersion")}
            </p>
          </EditDialog>
        )
      }
    }
  }

  return (
    <section className="mt-7 grid gap-4" aria-labelledby="style-heading">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="style-heading" className="font-serif text-2xl">
          {t("styleList")}
        </h2>
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondaryButton} onClick={() => open({ kind: "category" })}>
              {t("createCategory")}
            </button>
            {version.categories.length > 0 && (
              <button type="button" className={secondaryButton} onClick={() => open({ kind: "style" })}>
                {t("createStyle")}
              </button>
            )}
          </div>
        )}
      </div>
      {isAdmin && category && (
        <div className="flex flex-wrap gap-2" aria-label={t("categoryAdministration")}>
          <button type="button" className={secondaryButton} onClick={() => open({ kind: "category", category })}>
            {t("editCategory")}
          </button>
          <button
            type="button"
            className="error px-2 underline"
            onClick={() => open({ kind: "deleteCategory", category })}
          >
            {t("deleteCategory")}
          </button>
        </div>
      )}
      <StyleTable
        categories={version.categories}
        category={category ? categoryFilter : ""}
        selected={selected}
        onCategory={setCategoryFilter}
        onSelect={(row) => onSelection(selected === row.key ? "" : row.key)}
      />
      {selectedRow && (
        <StyleDetails
          key={selectedRow.key}
          row={selectedRow}
          onClose={() => {
            document.getElementById(`style-row-${selectedRow.key}`)?.focus()
            onSelection("")
          }}
          onEdit={isAdmin ? () => open({ kind: "style", row: selectedRow }) : undefined}
          onDelete={isAdmin ? () => open({ kind: "deleteStyle", row: selectedRow }) : undefined}
        />
      )}
      {renderEditor()}
    </section>
  )
}
