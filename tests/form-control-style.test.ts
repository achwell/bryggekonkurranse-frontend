// @vitest-environment node

import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"

import { test } from "vitest"

const styles = await readFile(new URL("../src/styles/_forms.scss", import.meta.url), "utf8")

test("text inputs, selects and textareas share the form control style", () => {
  assert.match(
    styles,
    /:is\(input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\):not\(\[type="file"\]\), select, textarea, \.form-control\)\s*\{([^}]*)\}/s,
  )
  const rule = styles.match(
    /:is\(input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\):not\(\[type="file"\]\), select, textarea, \.form-control\)\s*\{([^}]*)\}/s,
  )?.[1]
  assert.ok(rule)
  for (const property of [
    "width",
    "min-height",
    "border",
    "border-radius",
    "background",
    "padding",
    "color",
    "font-size",
  ])
    assert.match(rule, new RegExp(`\\b${property}:`))
})
