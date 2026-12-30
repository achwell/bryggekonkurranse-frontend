import { useEffect, useRef, useState } from "react"
import { useSearchParams } from "react-router"

import { ApiRequestError, deleteUser, listUsersPage, setJudgeActive, setUserLocked } from "@/api/client"
import { isSessionError } from "@/features/auth/sessionErrors"
import { t } from "@/i18n/messages"
import { dangerButton, primaryButton, secondaryButton } from "@/shared/buttonStyles"
import { useDebouncedValue } from "@/shared/useDebouncedValue"
import type { AdminUser } from "@/types"

import { UserEditor } from "./UserEditor"
import { UserTable } from "./UserTable"

type View = { kind: "list" } | { kind: "create" } | { kind: "edit" | "delete"; user: AdminUser }

export const AdminUsers = ({
  currentUserId,
  isMaster,
  refreshSession,
  organizations = [],
}: {
  currentUserId: string
  isMaster?: boolean
  refreshSession: () => Promise<void>
  organizations?: { id: string; name: string; roles: string[] }[]
}) => {
  const manageableOrganizations = isMaster ? organizations : organizations.filter((org) => org.roles.includes("ADMIN"))
  const [organizationId, setOrganizationId] = useState(
    manageableOrganizations[0]?.id ?? "",
  )
  const [view, setView] = useState<View>({ kind: "list" })
  const [request, setRequest] = useState(0)
  const [searchParams] = useSearchParams()
  const [result, setResult] = useState<{
    request: number
    queryKey: string
    users?: AdminUser[]
    totalItems?: number
    totalPages?: number
    page?: number
    error?: string
    accessLost?: boolean
  }>()
  const [notice, setNotice] = useState("")
  const [actionError, setActionError] = useState("")
  const [deleteError, setDeleteError] = useState("")
  const [deleting, setDeleting] = useState(false)
  const [updatingJudgeId, setUpdatingJudgeId] = useState<string>()
  const [updatingLockId, setUpdatingLockId] = useState<string>()
  const list = useRef<HTMLDivElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const requestedSize = Number(searchParams.get("size"))
  const pageSize = [10, 25, 50, 100].includes(requestedSize) ? requestedSize : 10
  const requestedPage = Math.max(0, Number(searchParams.get("side") ?? "1") - 1)
  const [sortColumn, sortDirection] = (searchParams.get("sortering") ?? "displayName.asc").split(".")
  const roles = searchParams.get("roller") ?? ""
  const search = searchParams.get("sok") ?? ""
  const debouncedSearch = useDebouncedValue(search)
  const queryKey = JSON.stringify([
    requestedPage,
    pageSize,
    debouncedSearch,
    roles,
    sortColumn === "email" ? "email" : "displayName",
    sortDirection === "desc" ? "desc" : "asc",
  ])
  const active = result?.request === request && result.queryKey === queryKey ? result : undefined

  useEffect(() => {
    const controller = new AbortController()
    void listUsersPage({
      query: {
        page: Number.isSafeInteger(requestedPage) ? requestedPage : 0,
        size: pageSize,
        search: debouncedSearch,
        roles,
        sort: sortColumn === "email" ? "email" : "displayName",
        direction: sortDirection === "desc" ? "desc" : "asc",
      },
      signal: controller.signal,
      cache: "no-store",
      throwOnError: true,
    })
      .then((response) => {
        if (!controller.signal.aborted) {
          const data = response.data
          setResult({
            request,
            queryKey,
            users: data.items,
            totalItems: data.totalItems,
            totalPages: data.totalPages,
            page: data.page,
          })
        }
      })
      .catch((error_: unknown) => {
        if (controller.signal.aborted) {
          return
        }
        const accessLost = isSessionError(error_)
        setResult({
          request,
          queryKey,
          accessLost,
          error: accessLost ? t("youDoNotHaveAccessToUserAdministration") : t("couldNotLoadUsers"),
        })
      })
    return () => controller.abort()
  }, [request, queryKey, requestedPage, pageSize, debouncedSearch, roles, sortColumn, sortDirection])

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
    setActionError("")
    if (view.kind === "edit" && view.user.id === currentUserId) {
      void refreshSession().catch(() => {})
    }
    setRequest((previous) => previous + 1)
    close()
  }

  const accessLost = () => {
    setNotice("")
    setActionError("")
    close()
    setResult({ request, queryKey, accessLost: true, error: t("youDoNotHaveAccessToUserAdministration") })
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
      } else if (error_ instanceof ApiRequestError && error_.status === 404) {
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
    setActionError("")
    setNotice("")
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
      } else if (error_ instanceof ApiRequestError && error_.status === 404) {
        saved(t("thisUserNoLongerExists"))
      } else {
        setActionError(t("couldNotUpdateJudgeStatus"))
      }
    } finally {
      setUpdatingJudgeId(undefined)
    }
  }

  const toggleLocked = async (user: AdminUser) => {
    setUpdatingLockId(user.id)
    setActionError("")
    setNotice("")
    try {
      await setUserLocked(user.id, !user.locked)
      saved(!user.locked ? t("userLocked") : t("userUnlocked"))
    } catch (error_) {
      if (isSessionError(error_)) accessLost()
      else if (error_ instanceof ApiRequestError && error_.status === 404) saved(t("thisUserNoLongerExists"))
      else setActionError(t("couldNotUpdateUserLock"))
    } finally {
      setUpdatingLockId(undefined)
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
          onSaved={saved}
          onCancel={close}
          onAccessLost={accessLost}
          organizationId={organizationId}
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
        {manageableOrganizations.length > 0 && (
          <label className="mb-4 block">
            {t("organization")}
            <select
              className="ml-3 rounded border p-2"
              value={organizationId}
              onChange={(event) => setOrganizationId(event.target.value)}
            >
              {manageableOrganizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {active?.users && (
          <button type="button" className={`${primaryButton} mb-4 block`} onClick={() => open({ kind: "create" })}>
            {t("createUser")}
          </button>
        )}
        {notice && <output className="notice mb-4 block">{notice}</output>}
        {actionError && (
          <p className="error mb-4" role="alert">
            {actionError}
          </p>
        )}
        {!active && (
          <output role="status" aria-live="polite" className="mb-4 inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-4 animate-spin rounded-full border-2 border-line-control border-t-malt-400"
            />
            {t("loadingUsers")}
          </output>
        )}
        {active?.error && (
          <>
            <p className="error" role="alert">
              {active.error}
            </p>
            {!active.accessLost && (
              <button type="button" className="switch" onClick={() => setRequest((current) => current + 1)}>
                {t("tryAgain")}
              </button>
            )}
          </>
        )}
        {tableUsers && (
          <div>
            <UserTable
              users={tableUsers}
              loading={!active}
              currentUserId={currentUserId}
              onEdit={(user) => open({ kind: "edit", user })}
              onDelete={(user) => open({ kind: "delete", user })}
              onToggleJudgeActive={toggleJudgeActive}
              onToggleLocked={toggleLocked}
              canLockUsers={isMaster}
              updatingJudgeId={updatingJudgeId}
              updatingLockId={updatingLockId}
              serverPage={{
                page: result?.page ?? 0,
                size: pageSize,
                totalPages: result?.totalPages ?? 0,
                totalItems: result?.totalItems ?? 0,
              }}
            />
          </div>
        )}
      </div>
    </>
  )
}
