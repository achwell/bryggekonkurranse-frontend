type OrganizationIdentity = { id: string }

const storageKey = "selectedOrganizationId"

export const getSelectedOrganizationId = () =>
  typeof localStorage === "undefined" ? null : localStorage.getItem(storageKey)

export const setSelectedOrganizationId = (id: string) => localStorage.setItem(storageKey, id)

export const clearSelectedOrganizationId = () => localStorage.removeItem(storageKey)

export const resolveSelectedOrganization = <T extends OrganizationIdentity>(
  organizations: readonly T[],
  selectedId = getSelectedOrganizationId(),
) => organizations.find(({ id }) => id === selectedId) ?? organizations[0]
