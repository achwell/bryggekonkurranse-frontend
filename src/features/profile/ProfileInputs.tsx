import type { UseFormRegisterReturn } from "react-hook-form"

import { t } from "@/i18n/messages"
import { FormInput } from "@/shared/forms/FormInput"

import type { ProfileInput } from "./profileSchema"

type Field = {
  key: keyof ProfileInput
  label: string
  autoComplete: string
  type?: "email" | "tel"
}

const fields: Field[] = [
  { key: "first_name", label: t("firstName"), autoComplete: "given-name" },
  { key: "middle_name", label: t("middleName"), autoComplete: "additional-name" },
  { key: "last_name", label: t("lastName"), autoComplete: "family-name" },
  { key: "brewery_name", label: t("breweryName"), autoComplete: "organization" },
  { key: "address", label: t("address"), autoComplete: "street-address" },
  { key: "zip", label: t("postalCode"), autoComplete: "postal-code" },
  { key: "city", label: t("city"), autoComplete: "address-level2" },
  { key: "phone", label: t("phoneNumber"), autoComplete: "tel", type: "tel" },
  { key: "email", label: t("emailAddress"), autoComplete: "email", type: "email" },
]

type ProfileInputsProps = {
  registerField: (key: keyof ProfileInput) => UseFormRegisterReturn
  errors: Partial<Record<keyof ProfileInput, { message?: string }>>
  namesInRow?: boolean
}

export const ProfileInputs = ({ registerField, errors, namesInRow = false }: ProfileInputsProps) => {
  return (
    <div className={namesInRow ? "grid gap-4 sm:grid-cols-6" : "grid gap-4 sm:grid-cols-2"}>
      {fields.map(({ key, label, autoComplete, type }) => (
        <div
          key={key}
          className={
            namesInRow
              ? key === "address" || key === "email"
                ? "sm:col-span-6"
                : key === "first_name" || key === "middle_name" || key === "last_name"
                  ? "sm:col-span-2"
                  : "sm:col-span-3"
              : key === "address" || key === "email"
                ? "sm:col-span-2"
                : undefined
          }
        >
          <FormInput
            label={label}
            error={errors[key]?.message}
            registration={registerField(key)}
            autoComplete={autoComplete}
            type={type}
            inputMode={key === "phone" ? "numeric" : undefined}
            maxLength={key === "phone" ? 8 : key === "brewery_name" ? 160 : undefined}
            pattern={key === "phone" ? "[0-9]{8}" : undefined}
            required={key !== "middle_name" && key !== "brewery_name"}
            aria-describedby={key === "brewery_name" ? "brewery-name-help" : undefined}
          />
          {key === "brewery_name" && (
            <p id="brewery-name-help" className="hint profile-hint">
              {t("breweryNameFallback")}
            </p>
          )}
        </div>
      ))}
    </div>
  )
}
