import { readFile } from "node:fs/promises"

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { useForm } from "react-hook-form"
import { afterEach, expect, it, vi } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"
import type { ProfileInput } from "../src/types"

const catalog = JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown
installMessages("nb", catalog)
setLanguage("nb")
const { ProfileInputs } = await import("../src/features/profile/ProfileInputs")

const Harness = ({ onCityChange }: { onCityChange?: (city: string) => void } = {}) => {
  const { register, setValue } = useForm<ProfileInput>({ defaultValues: { zip: "", city: "" } })
  return (
    <ProfileInputs
      registerField={(key) => register(key)}
      errors={{}}
      setCity={(city) => {
        setValue("city", city)
        onCityChange?.(city)
      }}
    />
  )
}

const deferred = () => {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it("ignores a late postal lookup response for an older zip code", async () => {
  const firstResponse = deferred()
  const secondResponse = deferred()
  const signals: AbortSignal[] = []
  const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
    signals.push(init?.signal as AbortSignal)
    return signals.length === 1 ? firstResponse.promise : secondResponse.promise
  })
  vi.stubGlobal("fetch", fetchMock)
  render(<Harness />)

  const zip = screen.getByLabelText(/Postnummer/)
  fireEvent.change(zip, { target: { value: "1111" } })
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
  fireEvent.change(zip, { target: { value: "2222" } })
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
  expect(signals[0].aborted).toBe(true)
  expect(signals[1].aborted).toBe(false)

  await act(async () => {
    secondResponse.resolve(Response.json({ data: { zipCode: "2222", city: "Bergen" } }))
    await secondResponse.promise
  })
  await waitFor(() => expect((screen.getByLabelText(/Poststed/) as HTMLInputElement).value).toBe("Bergen"))

  await act(async () => {
    firstResponse.resolve(Response.json({ data: { zipCode: "1111", city: "Oslo" } }))
    await firstResponse.promise
  })
  expect((screen.getByLabelText(/Poststed/) as HTMLInputElement).value).toBe("Bergen")
})

it("aborts a pending postal lookup when the form closes and ignores its late response", async () => {
  const pendingResponse = deferred()
  let requestSignal: AbortSignal | undefined
  const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
    requestSignal = init?.signal ?? undefined
    return pendingResponse.promise
  })
  const onCityChange = vi.fn()
  vi.stubGlobal("fetch", fetchMock)
  const view = render(<Harness onCityChange={onCityChange} />)

  fireEvent.change(screen.getByLabelText(/Postnummer/), { target: { value: "3333" } })
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
  view.unmount()

  expect(requestSignal?.aborted).toBe(true)
  await act(async () => {
    pendingResponse.resolve(Response.json({ data: { zipCode: "3333", city: "Trondheim" } }))
    await pendingResponse.promise
  })
  expect(onCityChange).not.toHaveBeenCalled()
})

it("retries a failed postal lookup and keeps the city field manually editable", async () => {
  const retryResponse = deferred()
  let attempts = 0
  const fetchMock = vi.fn(() => {
    attempts += 1
    return attempts === 1 ? Promise.reject(new Error("Lookup unavailable")) : retryResponse.promise
  })
  vi.stubGlobal("fetch", fetchMock)
  render(<Harness />)

  fireEvent.change(screen.getByLabelText(/Postnummer/), { target: { value: "0123" } })
  await screen.findByRole("alert")
  expect((screen.getByLabelText(/Poststed/) as HTMLInputElement).readOnly).toBe(false)

  fireEvent.click(screen.getByRole("button", { name: "Prøv igjen" }))
  const loadingStatus = await screen.findByRole("status")
  expect(loadingStatus.textContent).toContain("Slår opp poststed")
  expect(fetchMock).toHaveBeenCalledTimes(2)

  await act(async () => {
    retryResponse.resolve(Response.json({ data: { zipCode: "0123", city: "oslo" } }))
    await retryResponse.promise
  })
  await waitFor(() => expect((screen.getByLabelText(/Poststed/) as HTMLInputElement).value).toBe("Oslo"))
  expect(screen.queryByRole("alert")).toBeNull()

  fireEvent.change(screen.getByLabelText(/Poststed/), { target: { value: "Stavanger" } })
  expect((screen.getByLabelText(/Poststed/) as HTMLInputElement).value).toBe("Stavanger")
})
