import { useRef, useState, type FC, type ReactNode } from "react"

import { t } from "@/i18n/messages"
import { LoadError } from "@/shared/LoadError"

type Props = {
  isError: boolean
  isFetching: boolean
  retry: () => unknown
  loadingMessage: ReactNode
  children: ReactNode
  className?: string
  disabled?: boolean
}

export const QueryStatus: FC<Props> = ({
  isError,
  isFetching,
  retry,
  loadingMessage,
  children,
  className,
  disabled = false,
}) => {
  const [retrying, setRetrying] = useState(false)
  const retryInFlight = useRef(false)
  const busy = isFetching || retrying

  const retryQuery = async () => {
    if (retryInFlight.current || isFetching || disabled) return
    retryInFlight.current = true
    setRetrying(true)
    try {
      await retry()
    } finally {
      retryInFlight.current = false
      setRetrying(false)
    }
  }

  if (!isError && !busy) return null

  return (
    <div className={className} aria-busy={busy}>
      {busy && (
        <output role="status" aria-live="polite" className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-4 animate-spin rounded-full border-2 border-line-control border-t-malt-400"
          />
          {loadingMessage}
        </output>
      )}
      {(isError || retrying) && (
        <LoadError retry={() => void retryQuery()} disabled={busy || disabled}>
          {children}
        </LoadError>
      )}
    </div>
  )
}
