import clsx from "clsx"
import { AsYouType } from "libphonenumber-js"
import type { UseFormRegisterReturn } from "react-hook-form"

import { t } from "@/i18n/messages"
import { FormInput } from "@/shared/forms/FormInput"
import type { ProfileInput } from "@/types"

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
  setCity?: (city: string) => void
}

export const ProfileInputs = ({ registerField, errors, namesInRow = false, setCity }: ProfileInputsProps) => {
  return (
    <div className={clsx("grid gap-4", { "sm:grid-cols-6": namesInRow, "sm:grid-cols-2": !namesInRow })}>
      {fields.map(({ key, label, autoComplete, type }) => {
        const registration = registerField(key)
        const isWideField = key === "address" || key === "email"
        const isNameField = key === "first_name" || key === "middle_name" || key === "last_name"
        return (
          <div
            key={key}
            className={clsx({
              "sm:col-span-6": namesInRow && isWideField,
              "sm:col-span-2": (namesInRow && isNameField) || (!namesInRow && isWideField),
              "sm:col-span-3": namesInRow && !isWideField && !isNameField,
            })}
          >
            <FormInput
              label={label}
              error={errors[key]?.message}
              registration={
                key === "phone"
                  ? {
                      ...registration,
                      onChange: async (event) => {
                        const input = event.target
                        const cursor = input.selectionStart ?? input.value.length
                        const beforeCursor = input.value.slice(0, cursor)
                        const formattedBeforeCursor = new AsYouType("NO").input(beforeCursor)
                        input.value = new AsYouType("NO").input(input.value)
                        const nextCursor = formattedBeforeCursor.length
                        await registration.onChange(event)
                        input.setSelectionRange(nextCursor, nextCursor)
                      },
                    }
                  : key === "zip" && setCity
                    ? {
                        ...registration,
                        onChange: async (event) => {
                          const zip = event.target.value
                          await registration.onChange(event)
                          if (!/^\d{4}$/.test(zip)) {
                            return
                          }
                          try {
                            const response = await fetch(`https://webapi.no/api/v1/zipcode/${zip}`)
                            if (!response.ok) {
                              return
                            }
                            const result: unknown = await response.json()
                            if (
                              typeof result === "object" &&
                              result !== null &&
                              "data" in result &&
                              typeof result.data === "object" &&
                              result.data !== null &&
                              "zipCode" in result.data &&
                              result.data.zipCode === zip &&
                              "city" in result.data &&
                              typeof result.data.city === "string"
                            ) {
                              setCity(
                                result.data.city
                                  .toLocaleLowerCase("nb-NO")
                                  .replace(/^\p{L}/u, (letter) => letter.toLocaleUpperCase("nb-NO")),
                              )
                            }
                          } catch {
                            // Keep the city editable if the public lookup is unavailable.
                          }
                        },
                      }
                    : registration
              }
              autoComplete={autoComplete}
              type={type}
              inputMode={key === "phone" ? "tel" : key === "zip" ? "numeric" : undefined}
              maxLength={key === "brewery_name" ? 160 : undefined}
              pattern={key === "zip" ? "[0-9]{4}" : undefined}
              required={key !== "middle_name" && key !== "brewery_name"}
              aria-describedby={key === "brewery_name" ? "brewery-name-help" : undefined}
            />
            {key === "brewery_name" && (
              <p id="brewery-name-help" className="hint profile-hint">
                {t("breweryNameFallback")}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
