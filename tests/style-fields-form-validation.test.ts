import { readFile } from "node:fs/promises"

import { beforeAll, expect, it } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

let readStyle: typeof import("../src/features/style-guidelines/StyleFieldsForm").readStyle
let InputError: typeof import("../src/shared/forms/EditDialog").InputError

beforeAll(async () => {
  const catalog = JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown
  installMessages("nb", catalog)
  setLanguage("nb")
  ;({ readStyle } = await import("../src/features/style-guidelines/StyleFieldsForm"))
  ;({ InputError } = await import("../src/shared/forms/EditDialog"))
})

it("rejects a style entry field with an invalid type", () => {
  const form = new FormData()
  form.set("name", "Lys lager")
  form.set("code", "1A")
  form.set("entryFieldId", "field-1")
  form.set("field-label-field-1", "Base style")
  form.set("field-type-field-1", "NOT_A_STYLE_FIELD")

  expect(() => readStyle(form)).toThrow(InputError)
})
