import { zodResolver } from "@hookform/resolvers/zod"
import { FC, useId, useState } from "react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { choosePicture, uploadPicture } from "@/api/client"
import { apiErrorMessage } from "@/api/errorMessages"
import { localizedValidationError } from "@/features/auth/localCredentials"
import { t } from "@/i18n/messages"
import { primaryButton } from "@/shared/buttonStyles"
import { FieldLabel } from "@/shared/forms/FieldLabel"
import { QueryStatus } from "@/shared/QueryStatus"
import type { Profile } from "@/types"

const maxPictureBytes = 2 * 1024 * 1024
const pictureSchema = z.object({
  file: z
    .custom<FileList>((value) => value instanceof FileList)
    .refine((files) => files.length > 0, t("chooseAnImageFile"))
    .refine((files) => files[0].size <= maxPictureBytes, t("theImageFileMustBeNoLargerThan2")),
})

type ProfilePictureSettingsProps = {
  source: Profile["pictureSource"]
  customAvailable: boolean
  disabled: boolean
  onSaved: () => Promise<void>
}

export const ProfilePictureSettings: FC<ProfilePictureSettingsProps> = ({
  source,
  customAvailable,
  disabled,
  onSaved,
}) => {
  const helpId = useId()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [refreshFailed, setRefreshFailed] = useState(false)
  const [notice, setNotice] = useState("")
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
  } = useForm({
    resolver: zodResolver(pictureSchema, { error: localizedValidationError }),
  })
  const busy = disabled || saving || isSubmitting

  const save = async (change: () => Promise<unknown>) => {
    setSaving(true)
    setError("")
    setRefreshFailed(false)
    setNotice("")
    try {
      try {
        await change()
      } catch (failure) {
        setError(
          apiErrorMessage(failure, {
            fallback: t("couldNotSaveTheProfilePicturePleaseTryAgain"),
            byStatus: {
              400: t("chooseAValidPngOrJpegImageUpTo"),
              409: t("uploadACustomPictureBeforeSelectingIt"),
              413: t("theImageFileMustBeNoLargerThan2"),
              415: t("useAPngOrJpegImage"),
            },
          }),
        )
        return
      }
      setNotice(t("profilePictureUpdated"))
      try {
        await onSaved()
      } catch {
        setRefreshFailed(true)
        setError(t("profilePictureUpdatedButProfileCouldNotBeRefreshed"))
      }
    } finally {
      setSaving(false)
    }
  }

  const retryProfileRefresh = async () => {
    setSaving(true)
    try {
      await onSaved()
      setRefreshFailed(false)
      setError("")
    } catch {
      setRefreshFailed(true)
      setError(t("profilePictureUpdatedButProfileCouldNotBeRefreshed"))
    } finally {
      setSaving(false)
    }
  }

  const upload = async ({ file }: z.infer<typeof pictureSchema>) => {
    await save(async () => {
      await uploadPicture({ body: { file: file[0] }, throwOnError: true })
      reset()
    })
  }

  const select = (value: string) => {
    if (value !== "NONE" && value !== "CUSTOM") return
    void save(() => choosePicture({ body: { source: value }, throwOnError: true }))
  }

  return (
    <section className="mt-5 grid gap-3 rounded-xl border border-surface-highlight p-4" aria-busy={saving}>
      <label>
        {t("showProfilePicture")}{" "}
        <select
          value={source}
          disabled={busy}
          onChange={(event) => select(event.target.value)}
          className="min-h-11 rounded-lg border border-line-control bg-surface-subtle px-3"
        >
          <option value="NONE">{t("hideProfilePicture")}</option>
          <option value="CUSTOM" disabled={!customAvailable}>
            {t("customPicture")}
          </option>
        </select>
      </label>
      <form className="grid gap-3" noValidate onSubmit={handleSubmit(upload)} aria-busy={isSubmitting}>
        <label>
          <FieldLabel required>{customAvailable ? t("changeCustomPicture") : t("uploadCustomPicture")}</FieldLabel>
          <input
            type="file"
            {...register("file")}
            accept=".png,.jpg,.jpeg,image/png,image/jpeg"
            aria-describedby={helpId}
            disabled={busy}
            required
            className="file:mr-3 file:rounded-md file:border-0 file:bg-surface-highlight file:px-2 file:py-1 file:text-accent-strong"
          />
        </label>
        <p className="hint" id={helpId}>
          {t("pngOrJpegMax2Mb")}
        </p>
        {errors.file?.message && (
          <p className="error" role="alert">
            {errors.file.message}
          </p>
        )}
        <button type="submit" className={`${primaryButton} w-full`} disabled={busy}>
          {t("uploadAndShowPicture")}
        </button>
      </form>
      {notice && <output className="notice">{notice}</output>}
      <QueryStatus
        isError={refreshFailed}
        isFetching={saving && refreshFailed}
        retry={retryProfileRefresh}
        loadingMessage={t("refreshingAccount")}
        disabled={disabled}
      >
        {error}
      </QueryStatus>
      {error && !refreshFailed ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  )
}
