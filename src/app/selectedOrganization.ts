import { useSyncExternalStore } from "react"

type OrganizationIdentity = { id: string }

const storageKey = "selectedOrganizationId"

export const getSelectedOrganizationId = () =>
  typeof localStorage === "undefined" ? null : localStorage.getItem(storageKey)

const notify = () => window.dispatchEvent(new Event("selected-organization-change"))

export const setSelectedOrganizationId = (id: string) => {
  localStorage.setItem(storageKey, id)
  notify()
}

export const clearSelectedOrganizationId = () => {
  localStorage.removeItem(storageKey)
  notify()
}

const subscribe = (onChange: () => void) => {
  window.addEventListener("selected-organization-change", onChange)
  window.addEventListener("storage", onChange)
  return () => {
    window.removeEventListener("selected-organization-change", onChange)
    window.removeEventListener("storage", onChange)
  }
}

export const useSelectedOrganizationId = () => useSyncExternalStore(subscribe, getSelectedOrganizationId, () => null)

export const resolveSelectedOrganization = <T extends OrganizationIdentity>(
  organizations: readonly T[],
  selectedId = getSelectedOrganizationId(),
) => organizations.find(({ id }) => id === selectedId) ?? organizations[0]
