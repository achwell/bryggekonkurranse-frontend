import { type SubmitEvent, useCallback, useEffect, useRef, useState } from "react"

import {
  ApiRequestError,
  createOrganization,
  deleteOrganization,
  listOrganizations,
  setOrganizationLocked,
  updateOrganization,
  type OrganizationRecord,
} from "@/api/client"
import { apiErrorMessage } from "@/api/errorMessages"
import { t } from "@/i18n/messages"
import { dangerButton, primaryButton, secondaryButton } from "@/shared/buttonStyles"
import { QueryStatus } from "@/shared/QueryStatus"

export const Organizations = () => {
  const [organizations, setOrganizations] = useState<OrganizationRecord[]>([])
  const [name, setName] = useState("")
  const [organizationNumber, setOrganizationNumber] = useState("")
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState("")
  const [error, setError] = useState("")
  const [retrySave, setRetrySave] = useState<(() => void) | undefined>()
  const requestVersion = useRef(0)

  const refresh = useCallback(async () => {
    const request = ++requestVersion.current
    setLoading(true)
    try {
      const nextOrganizations = await listOrganizations()
      if (request === requestVersion.current) {
        setOrganizations(nextOrganizations)
        setHasLoaded(true)
        setError("")
      }
    } catch {
      if (request === requestVersion.current) setError(t("couldNotLoadOrganizations"))
    } finally {
      if (request === requestVersion.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    return () => {
      requestVersion.current++
    }
  }, [refresh])

  const save = async (
    operation: () => Promise<unknown>,
    success: string,
    afterSave?: () => void,
    isRetry = false,
  ): Promise<boolean> => {
    setBusy(true)
    if (!isRetry) {
      setError("")
      setRetrySave(undefined)
    }
    setNotice("")
    try {
      try {
        await operation()
      } catch (failure) {
        setRetrySave(() => () => {
          void save(operation, success, afterSave, true)
        })
        setError(
          apiErrorMessage(failure, {
            fallback: t("couldNotSaveOrganization"),
            byStatus: { 409: t("organizationIsInUseOrNameExists") },
          }),
        )
        return false
      }

      setRetrySave(undefined)
      await refresh()
      setNotice(success)
      afterSave?.()
      return true
    } finally {
      setBusy(false)
    }
  }

  const create = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextName = name.trim()
    if (!nextName) return
    await save(
      () => createOrganization(nextName, organizationNumber, logoDataUrl),
      t("organizationCreated"),
      () => {
        setName("")
        setOrganizationNumber("")
        setLogoDataUrl(null)
      },
    )
  }

  return (
    <section className="grid gap-5">
      <h1>{t("organizationAdministration")}</h1>
      {notice && <output className="notice">{notice}</output>}
      <QueryStatus
        isError={!!error}
        isFetching={loading || busy}
        retry={retrySave ?? (() => void refresh())}
        loadingMessage={busy && retrySave ? t("savingOrganization") : t("loadingOrganizations")}
      >
        {error}
      </QueryStatus>
      <form className="flex flex-wrap items-end gap-3" onSubmit={create}>
        <label className="grid gap-1">
          {t("organizationName")}
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={160} required />
        </label>
        <label className="grid gap-1">
          {t("organizationNumber")}
          <input
            value={organizationNumber}
            onChange={(event) => setOrganizationNumber(event.target.value.replace(/\D/g, "").slice(0, 9))}
            inputMode="numeric"
            pattern="[0-9]{9}"
            minLength={9}
            maxLength={9}
            required
          />
        </label>
        <OrganizationLogoInput value={logoDataUrl} onChange={setLogoDataUrl} />
        <button className={primaryButton} disabled={busy}>
          {t("createOrganization")}
        </button>
      </form>
      {hasLoaded && (
        <ul className="grid gap-3" aria-busy={loading || busy}>
          {organizations.map((organization) => (
            <OrganizationRow key={organization.id} organization={organization} busy={busy} save={save} />
          ))}
        </ul>
      )}
    </section>
  )
}

const OrganizationRow = ({
  organization,
  busy,
  save,
}: {
  organization: OrganizationRecord
  busy: boolean
  save: (operation: () => Promise<unknown>, success: string) => Promise<boolean>
}) => {
  const [name, setName] = useState(organization.name)
  const [organizationNumber, setOrganizationNumber] = useState(organization.organizationNumber)
  const [logoDataUrl, setLogoDataUrl] = useState(organization.logoDataUrl)

  useEffect(() => {
    setName(organization.name)
    setOrganizationNumber(organization.organizationNumber)
    setLogoDataUrl(organization.logoDataUrl)
  }, [organization.id, organization.name, organization.organizationNumber, organization.logoDataUrl])

  return (
    <li className="flex flex-wrap items-end gap-3 rounded border border-line-subtle p-3">
      <label className="grid min-w-64 flex-1 gap-1">
        {t("organizationName")}
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={160} required />
      </label>
      <label className="grid gap-1">
        {t("organizationNumber")}
        <input
          value={organizationNumber}
          onChange={(event) => setOrganizationNumber(event.target.value.replace(/\D/g, "").slice(0, 9))}
          inputMode="numeric"
          pattern="[0-9]{9}"
          minLength={9}
          maxLength={9}
          required
        />
      </label>
      <OrganizationLogoInput value={logoDataUrl} onChange={setLogoDataUrl} />
      <button
        type="button"
        className={secondaryButton}
        disabled={
          busy ||
          (name.trim() === organization.name &&
            organizationNumber === organization.organizationNumber &&
            logoDataUrl === organization.logoDataUrl)
        }
        onClick={() =>
          void save(
            () => updateOrganization(organization.id, name.trim(), organizationNumber, logoDataUrl),
            t("organizationUpdated"),
          )
        }
      >
        {t("saveChanges")}
      </button>
      <button
        type="button"
        className={secondaryButton}
        disabled={busy}
        onClick={() =>
          void save(
            () => setOrganizationLocked(organization.id, !organization.locked),
            organization.locked ? t("organizationUnlocked") : t("organizationLocked"),
          )
        }
      >
        {t(organization.locked ? "unlockOrganization" : "lockOrganization")}
      </button>
      <button
        type="button"
        className={dangerButton}
        disabled={busy}
        onClick={() => void save(() => deleteOrganization(organization.id), t("organizationDeleted"))}
      >
        {t("deleteAction")}
      </button>
    </li>
  )
}

const OrganizationLogoInput = ({
  value,
  onChange,
}: {
  value: string | null
  onChange: (value: string | null) => void
}) => (
  <div className="grid gap-1">
    <label>
      {t("organizationLogo")}
      <input
        type="file"
        accept="image/png,image/jpeg"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (!file) return
          if (file.size > 2 * 1024 * 1024 || !["image/png", "image/jpeg"].includes(file.type)) {
            event.target.setCustomValidity(t("invalidOrganizationLogo"))
            event.target.reportValidity()
            return
          }
          event.target.setCustomValidity("")
          const reader = new FileReader()
          reader.onload = () => {
            if (typeof reader.result === "string") onChange(reader.result)
          }
          reader.readAsDataURL(file)
        }}
      />
    </label>
    {value && (
      <div className="flex items-center gap-2">
        <img className="size-10 object-contain" src={value} alt={t("organizationLogo")} />
        <button type="button" className={secondaryButton} onClick={() => onChange(null)}>
          {t("removeOrganizationLogo")}
        </button>
      </div>
    )}
  </div>
)
