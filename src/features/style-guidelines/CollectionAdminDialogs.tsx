import {
  createStyleGuideline,
  deleteStyleGuideline,
  setDefaultStyleGuideline,
  updateStyleGuideline,
} from "@/api/client"
import { zBeverageType } from "@/api/generated/zod.gen"
import { t } from "@/i18n/messages"
import { EditDialog, inputBox, InputError, nameValue, textValue } from "@/shared/forms/EditDialog"
import { FieldLabel } from "@/shared/forms/FieldLabel"
import type { BeverageType } from "@/types"

import type { StyleGuidelineAdminAction } from "./StyleGuidelineAdminDialog"

type Action = Extract<
  StyleGuidelineAdminAction,
  { kind: "createGuideline" | "editGuideline" | "deleteGuideline" | "setDefault" }
>

type Props = {
  editor: Action
  guidelines?: readonly { id: string }[]
  close: () => void
  select: (guidelineId: string, versionId?: string) => void
  setNotice: (message: string) => void
  refreshLists: () => Promise<void> | void
  run: (action: () => Promise<void>) => Promise<void>
}

const BeverageTypeField = ({ value = "BEER" }: { value?: BeverageType }) => (
  <label>
    <FieldLabel required>{t("beverageType")}</FieldLabel>{" "}
    <select className={inputBox} name="beverageType" defaultValue={value} required>
      <option value="BEER">{t("beer")}</option>
      <option value="MEAD">{t("mead")}</option>
      <option value="CIDER">{t("pages")}</option>
    </select>
  </label>
)

const beverageTypeValue = (form: FormData): BeverageType => {
  const parsed = zBeverageType.safeParse(textValue(form, "beverageType"))
  if (!parsed.success) throw new InputError(t("checkTheFieldsAndTryAgain"))
  return parsed.data
}

export const CollectionAdminDialogs = ({ editor, guidelines, close, select, setNotice, refreshLists, run }: Props) => {
  switch (editor.kind) {
    case "createGuideline":
      return (
        <EditDialog
          title={t("createCollection")}
          onClose={close}
          onSubmit={(form) =>
            run(async () => {
              const { data } = await createStyleGuideline({
                body: {
                  name: nameValue(form, "name"),
                  beverageType: beverageTypeValue(form),
                },
                throwOnError: true,
              })
              await refreshLists()
              select(data.id)
              setNotice(t("collectionCreated"))
            })
          }
        >
          <label>
            <FieldLabel required>{t("collectionName")}</FieldLabel> <input name="name" maxLength={160} required />
          </label>
          <BeverageTypeField />
        </EditDialog>
      )
    case "setDefault":
      return (
        <EditDialog
          title={t("selectTheDefaultCollection")}
          submitLabel={t("setAsDefault")}
          onClose={close}
          onSubmit={() =>
            run(async () => {
              await setDefaultStyleGuideline({
                path: { guidelineId: editor.guideline.id },
                throwOnError: true,
              })
              await refreshLists()
              setNotice(t("defaultCollectionSet", { name: editor.guideline.name }))
            })
          }
        >
          <p>{t("defaultCollectionDescription", { collection: editor.guideline.name })}</p>
        </EditDialog>
      )
    case "editGuideline":
      return (
        <EditDialog
          title={t("editCollection")}
          onClose={close}
          onSubmit={(form) =>
            run(async () => {
              await updateStyleGuideline({
                path: { guidelineId: editor.guideline.id },
                body: {
                  name: nameValue(form, "name"),
                  beverageType: beverageTypeValue(form),
                },
                throwOnError: true,
              })
              await refreshLists()
              setNotice(t("collectionUpdated"))
            })
          }
        >
          <label>
            <FieldLabel required>{t("collectionName")}</FieldLabel>{" "}
            <input name="name" maxLength={160} required defaultValue={editor.guideline.name} />
          </label>
          <BeverageTypeField value={editor.guideline.beverageType} />
        </EditDialog>
      )
    case "deleteGuideline":
      return (
        <EditDialog
          title={t("deleteCollection")}
          submitLabel={t("deleteCollection")}
          conflictMessage={t("theCollectionCannotBeDeletedBecauseACompetitionUses")}
          destructive
          onClose={close}
          onSubmit={() =>
            run(async () => {
              const id = editor.guideline.id
              await deleteStyleGuideline({ path: { guidelineId: id }, throwOnError: true })
              select(guidelines?.find((item) => item.id !== id)?.id ?? "")
              await refreshLists()
              setNotice(t("collectionDeleted"))
            })
          }
        >
          <p>
            {t("delete")} <strong>{editor.guideline.name}</strong> {t("alongWithAllVersionsCategoriesAndStylesInThis")}
          </p>
        </EditDialog>
      )
  }
}
