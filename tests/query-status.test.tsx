import { readFile } from "node:fs/promises"

import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, expect, test } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"
import { QueryStatus } from "../src/shared/QueryStatus"

installMessages("nb", JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown)
setLanguage("nb")

afterEach(cleanup)

test("keeps retry visible and disabled with a loading status until retry resolves", async () => {
  let finishRetry: (() => void) | undefined
  const Harness = () => {
    const [isError, setIsError] = useState(true)
    const [isFetching, setIsFetching] = useState(false)
    const retry = () => {
      setIsFetching(true)
      return new Promise<void>((resolve) => {
        finishRetry = () => {
          setIsError(false)
          setIsFetching(false)
          resolve()
        }
      })
    }
    return (
      <QueryStatus isError={isError} isFetching={isFetching} retry={retry} loadingMessage="Laster liste …">
        Kunne ikke laste listen.
      </QueryStatus>
    )
  }

  const user = userEvent.setup()
  render(<Harness />)
  const retryButton = (await screen.findByRole("button", { name: "Prøv igjen" })) as HTMLButtonElement
  await user.click(retryButton)

  expect(retryButton.disabled).toBe(true)
  const status = await screen.findByRole("status")
  expect(status.textContent).toContain("Laster liste")
  expect(status.querySelector(".animate-spin")).toBeTruthy()

  finishRetry?.()
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
})

test("keeps retry disabled when the surrounding operation is unavailable", () => {
  render(
    <QueryStatus isError isFetching={false} disabled retry={() => {}} loadingMessage="Laster liste …">
      Kunne ikke laste listen.
    </QueryStatus>,
  )

  expect((screen.getByRole("button", { name: "Prøv igjen" }) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.queryByRole("status")).toBeNull()
})

test("starts only one retry when the retry control receives rapid repeated clicks", async () => {
  let finishRetry: (() => void) | undefined
  let retryCalls = 0
  const retry = () => {
    retryCalls += 1
    return new Promise<void>((resolve) => {
      finishRetry = resolve
    })
  }
  render(
    <QueryStatus isError isFetching={false} retry={retry} loadingMessage="Laster liste …">
      Kunne ikke laste listen.
    </QueryStatus>,
  )

  const retryButton = (await screen.findByRole("button", { name: "Prøv igjen" })) as HTMLButtonElement
  retryButton.click()
  retryButton.click()
  expect(retryCalls).toBe(1)

  finishRetry?.()
  await waitFor(() =>
    expect((screen.getByRole("button", { name: "Prøv igjen" }) as HTMLButtonElement).disabled).toBe(false),
  )
})
