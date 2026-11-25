import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { AuthRequestError, register as registerAccount } from "@/api/client"
import { ProfileInputs } from "@/features/profile/ProfileInputs"
import { profileSchema, profileValues } from "@/features/profile/profileSchema"
import { t } from "@/i18n/messages"
import { FormInput } from "@/shared/forms/FormInput"

import { localizedValidationError, passwordSchema } from "./localCredentials"

const registrationSchema = passwordSchema.extend({
  profile: profileSchema,
})

type Registration = z.infer<typeof registrationSchema>

type RegistrationFormProps = {
  onRegistered: () => void
  onCancel: () => void
}

export const RegistrationForm = ({ onRegistered, onCancel }: RegistrationFormProps) => {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registrationSchema, { error: localizedValidationError }),
    defaultValues: { password: "", profile: profileValues() },
  })

  const submit = async (values: Registration) => {
    try {
      await registerAccount({ body: values, throwOnError: true })
      onRegistered()
    } catch (failure) {
      if (failure instanceof AuthRequestError && failure.status === 409) {
        setError("profile.email", { message: t("thisEmailAddressIsAlreadyInUse") }, { shouldFocus: true })
      } else {
        const message =
          failure instanceof AuthRequestError && failure.status === 400
            ? t("checkTheProfileInformationAndPassword")
            : t("couldNotCreateTheAccountPleaseTryAgain")
        setError("root", { message })
      }
    }
  }

  return (
    <>
      <h1>{t("createAccount")}</h1>
      <form className="grid gap-4" noValidate onSubmit={handleSubmit(submit)} aria-busy={isSubmitting}>
        <ProfileInputs registerField={(key) => register(`profile.${key}`)} errors={errors.profile ?? {}} namesInRow />
        <FormInput
          label={t("password")}
          registration={register("password")}
          error={errors.password?.message}
          type="password"
          autoComplete="new-password"
          aria-describedby="registration-password-help"
          required
        />
        {!errors.password &&
          passwordSchema.shape.password.minLength != null &&
          passwordSchema.shape.password.maxLength != null && (
            <p className="hint" id="registration-password-help">
              {t("passwordCharacterRange", {
                min: passwordSchema.shape.password.minLength,
                max: passwordSchema.shape.password.maxLength,
              })}
            </p>
          )}
        {errors.root && (
          <p className="error" role="alert">
            {errors.root.message}
          </p>
        )}
        <button className="primary" disabled={isSubmitting}>
          {t("createAccount")}
        </button>
      </form>
      <button type="button" className="switch" disabled={isSubmitting} onClick={onCancel}>
        {t("backToSignIn")}
      </button>
    </>
  )
}
