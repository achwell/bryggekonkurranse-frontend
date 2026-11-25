import { zodResolver } from "@hookform/resolvers/zod"
import { Controller, useForm } from "react-hook-form"
import { z } from "zod"

import { AuthRequestError, createUser, updateUser } from "@/api/client"
import type { AdminUser } from "@/api/generated"
import { zAdminUserUpdate, zRole } from "@/api/generated/zod.gen"
import { localizedValidationError, passwordSchema } from "@/features/auth/localCredentials"
import { ProfileInputs } from "@/features/profile/ProfileInputs"
import { profileSchema, profileValues } from "@/features/profile/profileSchema"
import { t } from "@/i18n/messages"
import { secondaryButton } from "@/shared/forms/EditDialog"
import { FormInput } from "@/shared/forms/FormInput"

import { roleLabels } from "./roleLabels"

const roles = zRole.options
const credentials = z.object({ password: z.string() })
const fields = {
  profile: profileSchema,
  roles: zAdminUserUpdate.shape.roles,
}

type UserEditorProps = {
  user?: AdminUser
  currentUserId: string
  onSaved: (message: string) => void
  onCancel: () => void
  onAccessLost: () => void
}

export const UserEditor = ({ user, currentUserId, onSaved, onCancel, onAccessLost }: UserEditorProps) => {
  const schema = (user ? credentials : passwordSchema).extend(fields)
  const ownAccount = user?.id === currentUserId
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema, { error: localizedValidationError }),
    defaultValues: {
      password: "",
      profile: profileValues(user?.profile),
      roles: roles.filter((role) => user?.roles.includes(role)),
    },
  })

  const submit = async ({ password, profile, roles }: z.infer<typeof schema>) => {
    try {
      if (user) {
        const selectedRoles = ownAccount ? [...new Set([...roles, "ADMIN" as const])] : roles
        await updateUser({
          path: { id: user.id },
          body: { profile, roles: selectedRoles },
          throwOnError: true,
        })
      } else {
        await createUser({
          body: { password, profile },
          throwOnError: true,
        })
      }
      onSaved(user ? t("userUpdated") : t("userCreated"))
    } catch (failure) {
      if (failure instanceof AuthRequestError) {
        if (failure.status === 401 || failure.status === 403) {
          onAccessLost()
          return
        }
        if (failure.status === 409) {
          setError("profile.email", { message: t("thisEmailAddressIsAlreadyInUse") }, { shouldFocus: true })
          return
        }
        if (failure.status === 404) {
          setError("root", { message: t("thisUserNoLongerExists") })
          return
        }
      }
      setError("root", { message: t("couldNotSaveTheUserCheckTheInformationAnd") })
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} aria-busy={isSubmitting} noValidate>
      <h1>{user ? t("editNamedUser", { name: user.displayName }) : t("createUser")}</h1>
      <fieldset disabled={isSubmitting} className="grid min-w-0 gap-4">
        <ProfileInputs
          registerField={(key) => register(`profile.${key}`)}
          errors={errors.profile ?? {}}
          namesInRow={!user}
        />
        {user && (
          <fieldset className="flex flex-wrap gap-4">
            <legend className="mb-2 font-semibold">{t("rolesLabel")}</legend>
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
                        disabled={ownAccount && role === "ADMIN"}
                      />
                      {roleLabels[role]}
                    </label>
                  ))}
                </>
              )}
            />
          </fieldset>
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
        <div className="flex flex-wrap gap-3 pt-2">
          <button type="submit" className="primary w-auto!" disabled={!!user && !isDirty}>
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
