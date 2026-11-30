import { useEffect, useState } from "react"

import { AuthRequestError, deleteUser, listUsers } from "@/api/client"
import { t } from "@/i18n/messages"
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
  const active = result?.request === request ? result : undefined

  useEffect(() => {
    const controller = new AbortController()
    void listUsers({ signal: controller.signal, cache: "no-store", throwOnError: true })
      .then(({ data }) => {
        if (!controller.signal.aborted) setResult({ request, users: data })
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return
        const accessLost = failure instanceof AuthRequestError && [401, 403].includes(failure.status)
        setResult({
          request,
          accessLost,
          error: accessLost ? t("youDoNotHaveAccessToUserAdministration") : t("couldNotLoadUsers"),
        })
      })
    return () => controller.abort()
  }, [request])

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
    } catch (failure) {
      if (failure instanceof AuthRequestError && [401, 403].includes(failure.status)) {
        accessLost()
      } else if (failure instanceof AuthRequestError && failure.status === 404) {
        saved(t("thisUserNoLongerExists"))
      } else {
        setDeleteError(t("couldNotDeleteTheUserPleaseTryAgain"))
      }
    } finally {
      setDeleting(false)
    }
  }

  if (view.kind === "create" || view.kind === "edit") {
    return (
      <UserEditor
        user={view.kind === "edit" ? view.user : undefined}
        currentUserId={currentUserId}
        onSaved={saved}
        onCancel={close}
        onAccessLost={accessLost}
      />
    )
  }

  if (view.kind === "delete") {
    return (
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
          <button
            type="button"
            className="primary bg-red-800 hover:not-disabled:bg-red-900 sm:w-auto"
            disabled={deleting}
            onClick={() => remove(view.user)}
          >
            {t("deleteUser")}
          </button>
          <button type="button" className="px-3 underline" disabled={deleting} onClick={close}>
            {t("cancel")}
          </button>
        </div>
      </>
    )
  }

  return (
    <>
      <h1>{t("userAdministration")}</h1>
      {active?.users && (
        <button type="button" className="primary mb-4 block w-auto!" onClick={() => setView({ kind: "create" })}>
          {t("createUser")}
        </button>
      )}
      {notice && <output className="notice mb-4 block">{notice}</output>}
      {!active ? (
        <output>{t("loadingUsers")}</output>
      ) : active.users ? (
        <UserTable
          users={active.users}
          currentUserId={currentUserId}
          onEdit={(user) => setView({ kind: "edit", user })}
          onDelete={(user) => setView({ kind: "delete", user })}
        />
      ) : (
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
    </>
  )
}
