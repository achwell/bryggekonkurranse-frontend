import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { Link, useLocation } from "react-router"
import { z } from "zod"

import { AuthRequestError, login } from "@/api/client"
import { paths } from "@/app/paths"
import { localizedValidationError } from "@/features/auth/localCredentials"
import { t } from "@/i18n/messages"
import { primaryButton } from "@/shared/buttonStyles"
import { FormInput } from "@/shared/forms/FormInput"

const signInSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
})
type SignInValues = z.infer<typeof signInSchema>

type SignInProps = {
  checkingSession: boolean
  refreshSession: () => Promise<void>
}

export const SignIn = ({ checkingSession, refreshSession }: SignInProps) => {
  const { state } = useLocation()
  const message = typeof state?.message === "string" ? state.message : null
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({
    resolver: zodResolver(signInSchema, { error: localizedValidationError }),
    defaultValues: { email: "", password: "" },
  })
  const busy = checkingSession || isSubmitting

  const submit = async (credentials: SignInValues) => {
    try {
      await login({ body: credentials, throwOnError: true })
      await refreshSession()
    } catch (failure) {
      setError("root", {
        message:
          failure instanceof AuthRequestError && failure.status === 401
            ? t("incorrectEmailAddressOrPassword")
            : t("somethingWentWrongPleaseTryAgain"),
      })
    }
  }

  return (
    <>
      <h1>{t("signIn")}</h1>
      <form className="grid gap-4" noValidate onSubmit={handleSubmit(submit)} aria-busy={busy}>
        <FormInput
          label={t("emailAddress")}
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          registration={register("email")}
          error={errors.email?.message}
        />
        <FormInput
          label={t("password")}
          type="password"
          required
          autoComplete="current-password"
          registration={register("password")}
          error={errors.password?.message}
        />
        {errors.root && (
          <p className="error" role="alert">
            {errors.root.message}
          </p>
        )}
        {message && <output className="notice">{message}</output>}
        <button className={`${primaryButton} w-full`} disabled={busy}>
          {t("signIn")}
        </button>
      </form>
      <nav className="flex flex-wrap gap-x-4" aria-label={t("account")}>
        <Link className="switch" to={paths.forgotPassword}>
          {t("forgotPassword")}
        </Link>
        <Link className="switch" to={paths.registration}>
          {t("createAnAccount")}
        </Link>
        <Link className="switch" to={paths.createOrganization}>
          {t("createOrganizationWithAdmin")}
        </Link>
        <Link className="switch" to={`${paths.home}#demo-login`}>
          {t("demoLogin")}
        </Link>
      </nav>
    </>
  )
}
