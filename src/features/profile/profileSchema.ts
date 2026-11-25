import { z } from "zod"

import type { ProfileFields } from "@/api/generated"
import { zProfileFields } from "@/api/generated/zod.gen"
import { t } from "@/i18n/messages"

const fields = zProfileFields.shape
const requiredText = <T extends z.ZodType<string, string>>(schema: T, label: string) =>
  z
    .string()
    .trim()
    .min(1, t("requiredField", { field: label.toLocaleLowerCase() }))
    .pipe(schema)

// The form uses text inputs even when the API can return a missing profile value.
export const profileSchema = zProfileFields.extend({
  first_name: requiredText(fields.first_name.unwrap(), t("firstName")),
  middle_name: z.string().trim().pipe(fields.middle_name.unwrap().unwrap()),
  last_name: requiredText(fields.last_name.unwrap(), t("lastName")),
  address: requiredText(fields.address.unwrap(), t("address")),
  zip: requiredText(fields.zip.unwrap(), t("postalCode")),
  city: requiredText(fields.city.unwrap(), t("city")),
  phone: z
    .string()
    .trim()
    .min(1, t("requiredField", { field: t("phoneNumber").toLocaleLowerCase() }))
    .regex(/^[0-9]{8}$/, t("phoneNumberEightDigits"))
    .pipe(fields.phone.unwrap()),
  email: requiredText(fields.email.unwrap(), t("emailAddress")),
  brewery_name: z.string().trim().max(160).optional(),
})

export type ProfileInput = z.infer<typeof profileSchema>

export const profileValues = (profile?: ProfileFields): ProfileInput => {
  return {
    first_name: profile?.first_name ?? "",
    middle_name: profile?.middle_name ?? "",
    last_name: profile?.last_name ?? "",
    address: profile?.address ?? "",
    zip: profile?.zip ?? "",
    city: profile?.city ?? "",
    phone: profile?.phone ?? "",
    email: profile?.email ?? "",
    brewery_name: profile?.brewery_name ?? "",
  }
}
