import { readFile } from "node:fs/promises"

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { useForm } from "react-hook-form"
import { beforeEach, expect, it, vi } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"
import type { ProfileInput } from "../src/types"

const catalog = JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown
installMessages("nb", catalog)
setLanguage("nb")
const { ProfileInputs } = await import("../src/features/profile/ProfileInputs")

const Harness = () => {
  const { register, setValue } = useForm<ProfileInput>({ defaultValues: { zip: "", city: "" } })
  return <ProfileInputs registerField={(key) => register(key)} errors={{}} setCity={(city) => setValue("city", city)} />
}

const deferred = () => {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

beforeEach(() => vi.unstubAllGlobals())

it("ignores a late postal lookup response for an older zip code", async () => {
  const firstResponse = deferred()
  const secondResponse = deferred()
  const fetchMock = vi.fn().mockReturnValueOnce(firstResponse.promise).mockReturnValueOnce(secondResponse.promise)
  vi.stubGlobal("fetch", fetchMock)
  render(<Harness />)

  const zip = screen.getByLabelText(/Postnummer/)
  fireEvent.change(zip, { target: { value: "1111" } })
  fireEvent.change(zip, { target: { value: "2222" } })
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))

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
