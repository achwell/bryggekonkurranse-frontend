import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { z } from "zod"

import { ApiRequestError, updateProfile } from "@/api/client"
import { apiErrorMessage } from "@/api/errorMessages"
import { zJudgeQualification } from "@/api/generated/zod.gen"
import { localizedValidationError } from "@/features/auth/localCredentials"
import { JudgeQualificationFields } from "@/features/judging/JudgeQualificationFields"
import { t } from "@/i18n/messages"
import { primaryButton } from "@/shared/buttonStyles"
import { QueryStatus } from "@/shared/QueryStatus"
import type { JudgeQualification, ProfileFields } from "@/types"

import { ProfileInputs } from "./ProfileInputs"
import { profileSchema, profileValues } from "./profileSchema"

type ProfileFormProps = {
  profile: ProfileFields
  judgeQualifications?: JudgeQualification[]
  onSaved: () => Promise<void>
}

export const ProfileForm = ({ profile, judgeQualifications, onSaved }: ProfileFormProps) => {
  const [saved, setSaved] = useState(false)
  const [refreshFailed, setRefreshFailed] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const qualificationSchema = z.array(zJudgeQualification)
  const schema = profileSchema.extend({
    judge_qualifications:
      judgeQualifications === undefined
        ? qualificationSchema.optional()
        : qualificationSchema.min(1, t("selectAtLeastOneJudgeQualification")),
  })
  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema, { error: localizedValidationError }),
    values: { ...profileValues(profile), judge_qualifications: judgeQualifications },
  })

  const submit = async (values: z.output<typeof schema>) => {
    try {
      await updateProfile({
        body: { ...values, judge_qualifications: values.judge_qualifications ?? [] },
        throwOnError: true,
      })
    } catch (failure) {
      if (failure instanceof ApiRequestError && failure.status === 409) {
        setError("email", { message: t("thisEmailAddressIsAlreadyInUse") }, { shouldFocus: true })
        return
      }
      const message = apiErrorMessage(failure, {
        fallback: t("couldNotSaveTheProfilePleaseTryAgain"),
        byStatus: { 400: t("checkTheProfileInformationBeforeSaving") },
      })
      setError("root", { message })
      return
    }

    try {
      await onSaved()
      reset()
      setSaved(true)
      setRefreshFailed(false)
    } catch {
      reset(values)
      setSaved(false)
      setRefreshFailed(true)
    }
  }

  const retryRefresh = async () => {
    setRefreshing(true)
    try {
      await onSaved()
      setSaved(true)
      setRefreshFailed(false)
    } catch {
      setRefreshFailed(true)
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <>
      <form
        className="grid gap-4"
        noValidate
        onSubmit={handleSubmit(submit)}
        onChange={() => {
          setSaved(false)
          setRefreshFailed(false)
        }}
        aria-busy={isSubmitting || refreshing}
      >
        <ProfileInputs registerField={register} errors={errors} />
        {judgeQualifications !== undefined && (
          <Controller
            name="judge_qualifications"
            control={control}
            render={({ field }) => (
              <JudgeQualificationFields
                name={field.name}
                selected={field.value ?? []}
                onBlur={field.onBlur}
                onChange={field.onChange}
                error={errors.judge_qualifications?.message}
              />
            )}
          />
        )}
        {errors.root && (
          <p className="error" role="alert">
            {errors.root.message}
          </p>
        )}
        <QueryStatus
          isError={refreshFailed}
          isFetching={refreshing}
          retry={retryRefresh}
          loadingMessage={t("refreshingAccount")}
        >
          {t("profileSavedButAccountRefreshFailed")}
        </QueryStatus>
        {saved && <output className="notice">{t("profileSaved")}</output>}
        <button className={`${primaryButton} w-full`} disabled={!isDirty || isSubmitting || refreshing}>
          {t("saveProfile")}
        </button>
      </form>
    </>
  )
}
