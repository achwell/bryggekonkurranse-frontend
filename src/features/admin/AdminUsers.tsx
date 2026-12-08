import { useEffect, useRef, useState } from "react"

import { AuthRequestError, deleteUser, listUsers, setJudgeActive } from "@/api/client"
import { isSessionError } from "@/features/auth/sessionErrors"
import { t } from "@/i18n/messages"
import { dangerButton, primaryButton, secondaryButton } from "@/shared/buttonStyles"
import type { AdminUser } from "@/types"

import { UserEditor } from "./UserEditor"
import { UserTable } from "./UserTable"

type View = { kind: "list" } | { kind: "create" } | { kind: "edit" | "delete"; user: AdminUser }

export const AdminUsers = ({
  currentUserId,
  refreshSession,
}: {
  currentUserId: string
  refreshSession: () => Promise<void>
}) => {
  const [view, setView] = useState<View>({ kind: "list" })
  const [request, setRequest] = useState(0)
  const [result, setResult] = useState<{
    request: number
    users?: AdminUser[]
    error?: string
    accessLost?: boolean
  }>()
  const [notice, setNotice] = useState("")
  const [deleteError, setDeleteError] = useState("")
  const [deleting, setDeleting] = useState(false)
  const [updatingJudgeId, setUpdatingJudgeId] = useState<string>()
  const list = useRef<HTMLDivElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const active = result?.request === request ? result : undefined

  useEffect(() => {
    const controller = new AbortController()
    void listUsers({ signal: controller.signal, cache: "no-store", throwOnError: true })
      .then(({ data }) => {
        if (!controller.signal.aborted) setResult({ request, users: data })
      })
      .catch((error_: unknown) => {
        if (controller.signal.aborted) {
          return
        }
        const accessLost = isSessionError(error_)
        setResult({
          request,
          accessLost,
          error: accessLost ? t("youDoNotHaveAccessToUserAdministration") : t("couldNotLoadUsers"),
        })
      })
    return () => controller.abort()
  }, [request])

  useEffect(() => {
    if (view.kind !== "list" || !active || !returnFocus.current) {
      return
    }
    const previous = returnFocus.current
    returnFocus.current = null
    if (active.users && previous.isConnected) {
      previous.focus()
    } else {
      list.current?.querySelector<HTMLElement>('input[type="search"], button')?.focus()
    }
  }, [active, view.kind])

  const close = () => {
    setView({ kind: "list" })
    setDeleteError("")
  }

  const saved = (message: string) => {
    setNotice(message)
    if (view.kind === "edit" && view.user.id === currentUserId) {
      void refreshSession().catch(() => {})
    }
    setRequest((previous) => previous + 1)
    close()
  }

  const accessLost = () => {
    setNotice("")
    close()
    setResult({ request, accessLost: true, error: t("youDoNotHaveAccessToUserAdministration") })
    void refreshSession().catch(() => {})
  }

  const remove = async (user: AdminUser) => {
    setDeleting(true)
    setDeleteError("")
    try {
      await deleteUser({ path: { id: user.id }, throwOnError: true })
      saved(t("userDeleted"))
    } catch (error_) {
      if (isSessionError(error_)) {
        accessLost()
      } else if (error_ instanceof AuthRequestError && error_.status === 404) {
        saved(t("thisUserNoLongerExists"))
      } else {
        setDeleteError(t("couldNotDeleteTheUserPleaseTryAgain"))
      }
    } finally {
      setDeleting(false)
    }
  }

  const toggleJudgeActive = async (user: AdminUser) => {
    setUpdatingJudgeId(user.id)
    try {
      await setJudgeActive({
        path: { id: user.id },
        body: { active: !user.judgeActive },
        throwOnError: true,
      })
      saved(!user.judgeActive ? t("judgeMarkedActive") : t("judgeMarkedInactive"))
    } catch (error_) {
      if (isSessionError(error_)) {
        accessLost()
      } else if (error_ instanceof AuthRequestError && error_.status === 404) {
        saved(t("thisUserNoLongerExists"))
      } else {
        setNotice(t("couldNotUpdateJudgeStatus"))
      }
    } finally {
      setUpdatingJudgeId(undefined)
    }
  }

  const open = (next: View) => {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setView(next)
  }

  const tableUsers = result?.users
  return (
    <>
      {(view.kind === "create" || view.kind === "edit") && (
        <UserEditor
          user={view.kind === "edit" ? view.user : undefined}
          currentUserId={currentUserId}
          onSaved={saved}
          onCancel={close}
          onAccessLost={accessLost}
        />
      )}
      {view.kind === "delete" && (
        <>
          <h1>{t("deleteUser")}</h1>
          <p>
            {t("permanentlyDeleteTheAccountBelongingTo")}{" "}
            <strong>{view.user.profile.email ?? view.user.displayName}</strong> {t("permanently")}
          </p>
          {deleteError && (
            <p role="alert" className="error mt-3">
              {deleteError}
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-3" aria-busy={deleting}>
            <button type="button" className={dangerButton} disabled={deleting} onClick={() => remove(view.user)}>
              {t("deleteUser")}
            </button>
            <button type="button" className={secondaryButton} disabled={deleting} onClick={close}>
              {t("cancel")}
            </button>
          </div>
        </>
      )}
      <div ref={list} hidden={view.kind !== "list"}>
        <h1>{t("userAdministration")}</h1>
        {active?.users && (
          <button type="button" className={`${primaryButton} mb-4 block`} onClick={() => open({ kind: "create" })}>
            {t("createUser")}
          </button>
        )}
        {notice && <output className="notice mb-4 block">{notice}</output>}
        {!active && <output>{t("loadingUsers")}</output>}
        {active?.error && (
          <>
            <p className="error" role="alert">
              {active.error}
            </p>
            {!active.accessLost && (
              <button type="button" className="switch" onClick={() => setRequest(request + 1)}>
                {t("tryAgain")}
              </button>
            )}
          </>
        )}
        {tableUsers && (
          <div hidden={!active?.users}>
            <UserTable
              users={tableUsers}
              currentUserId={currentUserId}
              onEdit={(user) => open({ kind: "edit", user })}
              onDelete={(user) => open({ kind: "delete", user })}
              onToggleJudgeActive={toggleJudgeActive}
              updatingJudgeId={updatingJudgeId}
            />
          </div>
        )}
      </div>
    </>
  )
}
