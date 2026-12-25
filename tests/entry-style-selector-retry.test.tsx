import { readFile } from "node:fs/promises"

import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, expect, test, vi } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

installMessages("nb", JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown)
setLanguage("nb")
const { EntryStyleSelector } = await import("../src/features/competitions/EntryStyleSelector")

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test("keeps style retry disabled and shows progress while styles reload", async () => {
  let finishRetry: (() => void) | undefined
  const RetryHarness = () => {
    const [isFetching, setIsFetching] = useState(false)
    const [isError, setIsError] = useState(true)
    const retry = () => {
      setIsFetching(true)
      return new Promise<void>((resolve) => {
        finishRetry = () => {
          setIsFetching(false)
          setIsError(false)
          resolve()
        }
      })
    }
    return (
      <EntryStyleSelector
        isFetching={isFetching}
        isError={isError}
        retry={retry}
        selectedStyleId=""
        onSelect={() => {}}
      />
    )
  }
  const user = userEvent.setup()
  render(<RetryHarness />)

  const retryButton = (await screen.findByRole("button", { name: "Prøv igjen" })) as HTMLButtonElement
  await user.click(retryButton)

  expect(retryButton.disabled).toBe(true)
  const status = await screen.findByRole("status")
  expect(status.textContent).toContain("Laster stiler")
  expect(status.querySelector(".animate-spin")).toBeTruthy()

  finishRetry?.()
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
})
