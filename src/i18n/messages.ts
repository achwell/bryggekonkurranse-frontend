import { en } from "./en"
import { getLanguage } from "./language"
import { nb } from "./nb"

export type MessageKey = keyof typeof en

type Placeholders<S extends string> = S extends `${string}{${infer Name}}${infer Rest}`
  ? Name | Placeholders<Rest>
  : never

type TranslationArgs<K extends MessageKey> = [Placeholders<(typeof en)[K]>] extends [never]
  ? []
  : [values: Record<Placeholders<(typeof en)[K]>, string | number>]

export const t = <K extends MessageKey>(key: K, ...args: TranslationArgs<K>): string => {
  const message: string = getLanguage() === "en" ? en[key] : nb[key]
  const values: Record<string, string | number> | undefined = args[0]
  return values
    ? message.replace(/\{(\w+)\}/g, (_, name: string) => {
        if (!(name in values)) throw new Error(`Missing translation parameter: ${key}.${name}`)
        return String(values[name])
      })
    : message
}
