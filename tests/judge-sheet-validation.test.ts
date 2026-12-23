import { readFile } from "node:fs/promises"

import { beforeAll, describe, expect, it } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

let readJudgeSheet: typeof import("../src/features/judging/JudgeSheet").readJudgeSheet
let InputError: typeof import("../src/shared/forms/EditDialog").InputError
let criteria: typeof import("../src/features/judging/judgeSheetOptions").criteria

beforeAll(async () => {
  const catalog = JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown
  installMessages("nb", catalog)
  setLanguage("nb")
  ;({ readJudgeSheet } = await import("../src/features/judging/JudgeSheet"))
  ;({ InputError } = await import("../src/shared/forms/EditDialog"))
  ;({ criteria } = await import("../src/features/judging/judgeSheetOptions"))
})

const validForm = () => {
  const form = new FormData()
  form.set("qualification", "BREWER")
  form.set("container", "GLASS_BOTTLE")
  form.set("fill", "NORMAL")
  form.set("color", "GOLD")
  form.set("clarity", "CLEAR")
  form.set("body", "MEDIUM")
  form.set("carbonation", "MEDIUM")
  for (const criterion of criteria) {
    form.set(`${criterion.key}Description`, "A valid judging note")
    form.set(`${criterion.key}Score`, String(criterion.maximum))
  }
  return form
}

describe("readJudgeSheet enum validation", () => {
  it.each(["qualification", "container", "fill", "color", "clarity", "body", "carbonation"])(
    "rejects an invalid %s value",
    (field) => {
      const form = validForm()
      form.set(field, "INVALID_VALUE")
      expect(() => readJudgeSheet(form)).toThrow(InputError)
    },
  )
})
