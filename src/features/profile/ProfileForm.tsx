import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { z } from "zod"

import { AuthRequestError, updateProfile } from "@/api/client"
import type { JudgeQualification, ProfileFields } from "@/api/generated"
import { zJudgeQualification } from "@/api/generated/zod.gen"
import { localizedValidationError } from "@/features/auth/localCredentials"
import { qualificationLabels } from "@/features/judging/judgeQualifications"
import { t } from "@/i18n/messages"
import { FieldLabel } from "@/shared/forms/FieldLabel"

import { ProfileInputs } from "./ProfileInputs"
import { profileSchema, profileValues } from "./profileSchema"
import type { ProfileInput } from "./profileSchema"

type ProfileFormProps = {
  profile: ProfileFields
  judgeQualifications?: JudgeQualification[]
  onSaved: () => Promise<void>
}

export const ProfileForm = ({ profile, judgeQualifications, onSaved }: ProfileFormProps) => {
  const [saved, setSaved] = useState(false)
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

  const submit = async (values: ProfileInput & { judge_qualifications?: JudgeQualification[] }) => {
    try {
      await updateProfile({ body: values, throwOnError: true })
      await onSaved()
      reset()
      setSaved(true)
    } catch (failure) {
      if (failure instanceof AuthRequestError && failure.status === 409) {
        setError("email", { message: t("thisEmailAddressIsAlreadyInUse") }, { shouldFocus: true })
        return
      }
      const message =
        failure instanceof AuthRequestError && failure.status === 400
          ? t("checkTheProfileInformationBeforeSaving")
          : t("couldNotSaveTheProfilePleaseTryAgain")
      setError("root", { message })
    }
  }

  return (
    <>
      <form
        className="grid gap-4"
        noValidate
        onSubmit={handleSubmit(submit)}
        onChange={() => setSaved(false)}
        aria-busy={isSubmitting}
      >
        <ProfileInputs registerField={register} errors={errors} />
        {judgeQualifications !== undefined && (
          <fieldset
            className="grid gap-2 rounded-xl border border-harbor-200 p-3"
            aria-describedby="qualification-help"
          >
            <legend className="px-1 font-semibold">
              <FieldLabel required>{t("judgeQualification")}</FieldLabel>
            </legend>
            <p id="qualification-help" className="text-sm text-harbor-800">
              {t("selectAtLeastOneQualification")}
            </p>
            <Controller
              name="judge_qualifications"
              control={control}
              render={({ field }) => {
                const selected = field.value ?? []
                return (
                  <>
                    {zJudgeQualification.options.map((qualification) => (
                      <label key={qualification} className="inline-flex! w-fit items-center gap-2">
                        <input
                          type="checkbox"
                          name={field.name}
                          value={qualification}
                          checked={selected.includes(qualification)}
                          onBlur={field.onBlur}
                          onChange={(event) => {
                            if (!event.target.checked) {
                              field.onChange(selected.filter((item) => item !== qualification))
                            } else if (qualification === "NOT_CERTIFIED") {
                              field.onChange([qualification])
                            } else {
                              field.onChange([...selected.filter((item) => item !== "NOT_CERTIFIED"), qualification])
                            }
                          }}
                          className="size-4! min-h-0! shrink-0 p-0!"
                        />
                        {qualificationLabels[qualification]}
                      </label>
                    ))}
                  </>
                )
              }}
            />
            {errors.judge_qualifications?.message && (
              <p className="error" role="alert">
                {errors.judge_qualifications.message}
              </p>
            )}
          </fieldset>
        )}
        {errors.root && (
          <p className="error" role="alert">
            {errors.root.message}
          </p>
        )}
        {saved && <output className="notice">{t("profileSaved")}</output>}
        <button className="primary" disabled={!isDirty || isSubmitting}>
          {t("saveProfile")}
        </button>
      </form>
    </>
  )
}
