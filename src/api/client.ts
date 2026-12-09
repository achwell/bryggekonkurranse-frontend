import { getApiBaseUrl } from "@/api/apiBaseUrl"
import { csrf } from "@/api/generated"
import { client } from "@/api/generated/client.gen"
import { getLocale } from "@/i18n/language"

export {
  getCompetitionResults,
  previewCompetitionResults,
  publishCompetitionResults,
  assignJudge,
  closeJudgingRound,
  createJudgingPanel,
  createJudgingRound,
  deleteJudgingPanel,
  deleteJudgingRound,
  disqualifyAssignedEntry,
  disqualifyEntry,
  reinstateEntry,
  updateJudgingPanel,
  updateJudgingPanelDetails,
  updateJudgingSite,
  getJudgingWorkspace,
  getCompetitionOrganizers,
  updateCompetitionOrganizers,
  listJudgeAssignments,
  removeJudgeAssignment,
  saveJudgeReview,
  createBeerEntry,
  deleteBeerEntry,
  listBeerEntries,
  listEntryStyles,
  getEntryStyleFields,
  updateBeerEntry,
  createCompetition,
  deleteCompetition,
  listCompetitions,
  updateCompetition,
  createStyleGuideline,
  createStyleGuidelineVersion,
  importStyleGuidelineVersion,
  uploadStyleGuidelineVersionSource,
  previewStyleGuidelineImport,
  deleteStyleGuideline,
  deleteStyleGuidelineVersion,
  getStyleGuideline,
  getStyleGuidelineVersion,
  listStyleGuidelines,
  setDefaultStyleGuideline,
  setDefaultStyleVersion,
  updateStyleGuideline,
  updateStyleGuidelineVersion,
  createUser,
  deleteUser,
  listUsers,
  updateUser,
  choosePicture,
  logout,
  profile,
  login,
  register,
  updateProfile,
  uploadPicture,
} from "@/api/generated"

export const setJudgeActive = (options: { path: { id: string }; body: { active: boolean }; throwOnError: true }) =>
  client.put({
    url: "/api/v1/admin/users/{id}/judge-active",
    ...options,
    headers: { "Content-Type": "application/json" },
  })

export const AuthRequestError = class AuthRequestError extends Error {
  constructor(readonly status: number) {
    super(`Authentication API returned ${status}`)
  }
}

client.setConfig({ baseUrl: getApiBaseUrl(window.location), credentials: "include" })
let csrfCache: { sessionKey: number; token: string; headerName: string } | undefined
let csrfRequest: { sessionKey: number; promise: Promise<{ token: string; headerName: string }> } | undefined
let sessionKey = 0

const invalidateCsrf = () => {
  sessionKey += 1
  csrfCache = undefined
  csrfRequest = undefined
}

const getCsrf = async () => {
  const key = sessionKey
  if (csrfCache?.sessionKey === key) return csrfCache
  if (csrfRequest?.sessionKey === key) return csrfRequest.promise

  const promise = csrf({ cache: "no-store", throwOnError: true })
    .then(({ data }) => {
      const value = { sessionKey: key, token: data.token, headerName: data.headerName }
      if (sessionKey === key) csrfCache = value
      return value
    })
    .finally(() => {
      if (csrfRequest?.sessionKey === key) csrfRequest = undefined
    })
  csrfRequest = { sessionKey: key, promise }
  return promise
}

client.interceptors.request.use(async (request) => {
  request.headers.set("Accept-Language", getLocale())
  if (["GET", "HEAD", "OPTIONS", "TRACE"].includes(request.method)) return request

  const token = await getCsrf()
  if (request.signal.aborted) throw new DOMException("The request was aborted", "AbortError")
  request.headers.set(token.headerName, token.token)
  return request
})
client.interceptors.response.use((response) => {
  const isSessionTransition = /\/api\/v1\/auth\/(?:login|logout)(?:\?|$)/u.test(response.url)
  if (isSessionTransition) invalidateCsrf()
  if (!response.ok) {
    if (response.status === 403) invalidateCsrf()
    throw new AuthRequestError(response.status)
  }
  return response
})
