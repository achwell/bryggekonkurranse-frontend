import { zodResolver } from "@hookform/resolvers/zod"
import { useEffect, useState } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { z } from "zod"

import { ApiRequestError, createUser, setOrganizationMembership, updateUser } from "@/api/client"
import { apiErrorMessage } from "@/api/errorMessages"
import { zJudgeQualification } from "@/api/generated/zod.gen"
import { localizedValidationError, passwordSchema } from "@/features/auth/localCredentials"
import { isSessionError } from "@/features/auth/sessionErrors"
import { JudgeQualificationFields } from "@/features/judging/JudgeQualificationFields"
import { ProfileInputs } from "@/features/profile/ProfileInputs"
import { profileSchema, profileValues } from "@/features/profile/profileSchema"
import { t } from "@/i18n/messages"
import { primaryButton, secondaryButton } from "@/shared/buttonStyles"
import { FormInput } from "@/shared/forms/FormInput"
import { QueryStatus } from "@/shared/QueryStatus"
import type { AdminUser } from "@/types"

import { roleLabels } from "./roleLabels"

const roles = ["ADMIN", "ORGANIZER", "JUDGE"] as const
const credentials = z.object({ password: z.string() })
const fields = {
  profile: profileSchema,
  roles: z.array(z.enum(roles)),
  judgeQualifications: z.array(zJudgeQualification),
  organizationMember: z.boolean(),
}
type MembershipRetry = { roles: (typeof roles)[number][]; organizationMember: boolean }

type UserEditorProps = {
  user?: AdminUser
  onSaved: (message: string) => void
  onCancel: () => void
  onAccessLost: () => void
  organizationId: string
}

export const UserEditor = ({ user, onSaved, onCancel, onAccessLost, organizationId }: UserEditorProps) => {
  const [membershipRetry, setMembershipRetry] = useState<MembershipRetry | null>(null)
  const [membershipError, setMembershipError] = useState<string | null>(null)
  const [retryingMembership, setRetryingMembership] = useState(false)
  const schema = (user ? credentials : passwordSchema).extend(fields)
  const {
    register,
    control,
    handleSubmit,
    setError,
    setFocus,
    setValue,
    formState: { errors, isDirty, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema, { error: localizedValidationError }),
    defaultValues: {
      password: "",
      profile: profileValues(user?.profile),
      roles: roles.filter((role) =>
        user?.organizations?.find((org) => org.id === organizationId)?.roles.includes(role),
      ),
      organizationMember: user?.organizations?.some((org) => org.id === organizationId) ?? true,
      judgeQualifications: user?.judgeQualifications?.length ? user.judgeQualifications : ["NOT_CERTIFIED" as const],
    },
  })

  useEffect(() => {
    setFocus("profile.first_name")
  }, [setFocus])

  const formRoles = useWatch({ control, name: "roles" })
  const organizationMember = useWatch({ control, name: "organizationMember" })

  const handleFailure = (
    failure: unknown,
    emailConflict: boolean,
    fallback = t("couldNotSaveTheUserCheckTheInformationAnd"),
  ) => {
    if (isSessionError(failure)) {
      onAccessLost()
      return
    }
    if (emailConflict && failure instanceof ApiRequestError && failure.status === 409) {
      setError(
        "profile.email",
        { message: apiErrorMessage(failure, { fallback: t("thisEmailAddressIsAlreadyInUse") }) },
        { shouldFocus: true },
      )
      return
    }
    setError("root", {
      message: apiErrorMessage(failure, {
        fallback,
        byStatus: { 404: t("thisUserNoLongerExists") },
      }),
    })
  }

  const submit = async ({
    password,
    profile,
    roles,
    judgeQualifications,
    organizationMember,
  }: z.infer<typeof schema>) => {
    if (user && roles.includes("JUDGE") && judgeQualifications.length === 0) {
      setError("judgeQualifications", { message: t("selectAtLeastOneJudgeQualification") })
      return
    }
    try {
      if (user) {
        const selectedRoles = roles
        await updateUser({
          path: { id: user.id },
          body: {
            profile,
            roles: ["BREWER"],
            judgeQualifications: selectedRoles.includes("JUDGE") ? judgeQualifications : [],
          },
          throwOnError: true,
        })
      } else {
        await createUser({
          query: organizationId ? { organizationId } : undefined,
          body: { password, profile },
          throwOnError: true,
        })
      }
    } catch (failure) {
      handleFailure(failure, true)
      return
    }

    if (user) {
      try {
        await setOrganizationMembership(organizationId, user.id, roles, organizationMember)
      } catch (failure) {
        if (isSessionError(failure)) {
          onAccessLost()
          return
        }
        setMembershipRetry({ roles, organizationMember })
        setMembershipError(
          apiErrorMessage(failure, {
            fallback: t("userProfileUpdatedButOrganizationMembershipCouldNotBeSaved"),
            byStatus: { 404: t("thisUserNoLongerExists") },
          }),
        )
        return
      }
    }

    onSaved(user ? t("userUpdated") : t("userCreated"))
  }

  const retryMembership = async () => {
    if (!user || !membershipRetry || retryingMembership) return
    setRetryingMembership(true)
    try {
      await setOrganizationMembership(
        organizationId,
        user.id,
        membershipRetry.roles,
        membershipRetry.organizationMember,
      )
      setMembershipRetry(null)
      setMembershipError(null)
      onSaved(t("userUpdated"))
    } catch (failure) {
      if (isSessionError(failure)) {
        onAccessLost()
        return
      }
      setMembershipError(
        apiErrorMessage(failure, {
          fallback: t("userProfileUpdatedButOrganizationMembershipCouldNotBeSaved"),
          byStatus: { 404: t("thisUserNoLongerExists") },
        }),
      )
    } finally {
      setRetryingMembership(false)
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} aria-busy={isSubmitting || retryingMembership} noValidate>
      <h1>{user ? t("editNamedUser", { name: user.displayName }) : t("createUser")}</h1>
      <fieldset disabled={isSubmitting || retryingMembership} className="grid min-w-0 gap-4">
        <ProfileInputs
          registerField={(key) => register(`profile.${key}`)}
          errors={errors.profile ?? {}}
          namesInRow={!user}
          setCity={(city) => setValue("profile.city", city, { shouldDirty: true, shouldValidate: true })}
        />
        {user && (
          <label className="inline-flex! w-fit items-center gap-2">
            <input type="checkbox" {...register("organizationMember")} />
            {t("memberOfOrganization")}
          </label>
        )}
        {user && (
          <fieldset disabled={!organizationMember} className="flex flex-wrap gap-4">
            <legend className="mb-2 font-semibold">{t("organizationRoles")}</legend>
            <Controller
              name="roles"
              control={control}
              render={({ field }) => (
                <>
                  {roles.map((role) => (
                    <label key={role} className="inline-flex! w-fit items-center gap-2">
                      <input
                        type="checkbox"
                        name={field.name}
                        value={role}
                        className="size-4! min-h-0! shrink-0 appearance-auto p-0!"
                        checked={field.value.includes(role)}
                        onBlur={field.onBlur}
                        onChange={(event) =>
                          field.onChange(
                            event.target.checked
                              ? roles.filter((item) => item === role || field.value.includes(item))
                              : field.value.filter((item) => item !== role),
                          )
                        }
                        disabled={false}
                      />
                      {roleLabels[role]}
                    </label>
                  ))}
                </>
              )}
            />
          </fieldset>
        )}
        {user && formRoles.includes("JUDGE") && (
          <Controller
            name="judgeQualifications"
            control={control}
            render={({ field }) => (
              <JudgeQualificationFields
                name={field.name}
                selected={field.value}
                onBlur={field.onBlur}
                onChange={field.onChange}
                error={errors.judgeQualifications?.message}
              />
            )}
          />
        )}
        {!user && (
          <FormInput
            label={t("password")}
            registration={register("password")}
            error={errors.password?.message}
            type="password"
            autoComplete="new-password"
            required
          />
        )}
        {errors.root && (
          <p className="error" role="alert">
            {errors.root.message}
          </p>
        )}
        <QueryStatus
          isError={!!membershipError}
          isFetching={retryingMembership}
          retry={retryMembership}
          loadingMessage={t("updatingOrganizationMembership")}
        >
          {membershipError}
        </QueryStatus>
        <div className="flex flex-wrap gap-3 pt-2">
          <button type="submit" className={primaryButton} disabled={!!user && !isDirty}>
            {user ? t("saveChanges") : t("createUser")}
          </button>
          <button type="button" className={secondaryButton} onClick={onCancel}>
            {t("cancel")}
          </button>
        </div>
      </fieldset>
    </form>
  )
}
