import clsx from "clsx"
import { AsYouType } from "libphonenumber-js"
import { useEffect, useRef, useState } from "react"
import type { UseFormRegisterReturn } from "react-hook-form"

import { t } from "@/i18n/messages"
import { QueryStatus } from "@/shared/QueryStatus"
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
  const latestZipRequest = useRef(0)
  const activeZipRequest = useRef<AbortController | null>(null)
  const latestZip = useRef("")
  const cityEditedManually = useRef(false)
  const [zipLookupFetching, setZipLookupFetching] = useState(false)
  const [zipLookupError, setZipLookupError] = useState(false)

  const lookupCity = async (zip: string, requestId: number) => {
    const controller = new AbortController()
    activeZipRequest.current = controller
    setZipLookupFetching(true)
    setZipLookupError(false)
    try {
      const response = await fetch(`https://webapi.no/api/v1/zipcode/${zip}`, { signal: controller.signal })
      if (!response.ok) throw new Error("Postal code lookup failed")
      const result: unknown = await response.json()
      if (
        typeof result !== "object" ||
        result === null ||
        !("data" in result) ||
        typeof result.data !== "object" ||
        result.data === null ||
        !("zipCode" in result.data) ||
        result.data.zipCode !== zip ||
        !("city" in result.data) ||
        typeof result.data.city !== "string"
      ) throw new Error("Postal code lookup returned invalid data")

      if (requestId === latestZipRequest.current && latestZip.current === zip && !cityEditedManually.current) {
        setCity?.(
          result.data.city
            .toLocaleLowerCase("nb-NO")
            .replace(/^\p{L}/u, (letter) => letter.toLocaleUpperCase("nb-NO")),
        )
      }
    } catch {
      if (!controller.signal.aborted && requestId === latestZipRequest.current) setZipLookupError(true)
    } finally {
      if (activeZipRequest.current === controller) activeZipRequest.current = null
      if (requestId === latestZipRequest.current) setZipLookupFetching(false)
    }
  }

  const retryZipLookup = () => {
    const zip = latestZip.current
    if (!/^\d{4}$/.test(zip)) return
    const requestId = ++latestZipRequest.current
    activeZipRequest.current?.abort()
    activeZipRequest.current = null
    cityEditedManually.current = false
    return lookupCity(zip, requestId)
  }

  useEffect(
    () => () => {
      latestZipRequest.current++
      activeZipRequest.current?.abort()
      activeZipRequest.current = null
    },
    [],
  )

  return (
    <div className={clsx("grid gap-4", { "sm:grid-cols-6": namesInRow, "sm:grid-cols-2": !namesInRow })}>
      {fields.map(({ key, label, autoComplete, type }) => {
        const registration = registerField(key)
        let inputRegistration = registration
        let inputMode: "tel" | "numeric" | undefined
        if (key === "phone") inputMode = "tel"
        else if (key === "zip") inputMode = "numeric"
        if (key === "phone") {
          inputRegistration = {
            ...registration,
            onChange: async (event) => {
              const input = event.target
              const cursor = input.selectionStart ?? input.value.length
              const beforeCursor = input.value.slice(0, cursor)
              const formattedBeforeCursor = new AsYouType("NO").input(beforeCursor)
              input.value = new AsYouType("NO").input(input.value)
              await registration.onChange(event)
              input.setSelectionRange(formattedBeforeCursor.length, formattedBeforeCursor.length)
            },
          }
        } else if (key === "zip" && setCity) {
          inputRegistration = {
            ...registration,
            onChange: async (event) => {
              const zip = event.target.value
              const requestId = ++latestZipRequest.current
              latestZip.current = zip
              cityEditedManually.current = false
              activeZipRequest.current?.abort()
              activeZipRequest.current = null
              setZipLookupFetching(false)
              setZipLookupError(false)
              await registration.onChange(event)
              if (requestId !== latestZipRequest.current || !/^\d{4}$/.test(zip)) return
              void lookupCity(zip, requestId)
            },
          }
        } else if (key === "city" && setCity) {
          inputRegistration = {
            ...registration,
            onChange: async (event) => {
              cityEditedManually.current = true
              setZipLookupError(false)
              await registration.onChange(event)
            },
          }
        }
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
              registration={inputRegistration}
              autoComplete={autoComplete}
              type={type}
              inputMode={inputMode}
              maxLength={key === "brewery_name" ? 160 : undefined}
              pattern={key === "zip" ? "[0-9]{4}" : undefined}
              required={key !== "middle_name" && key !== "brewery_name"}
              aria-describedby={key === "brewery_name" ? "brewery-name-help" : undefined}
            />
            {key === "city" && setCity && (
              <QueryStatus
                isError={zipLookupError}
                isFetching={zipLookupFetching}
                retry={retryZipLookup}
                loadingMessage={t("lookingUpPostalCode")}
              >
                {t("couldNotLoadCityFromPostalCode")}
              </QueryStatus>
            )}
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
