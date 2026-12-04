import { csrf } from "@/api/generated";
import { client } from "@/api/generated/client.gen";
import { getLocale } from "@/i18n/language";

export {
  getCompetitionResults,
  previewCompetitionResults,
  publishCompetitionResults,
  assignJudge,
  closeJudgingRound,
  createJudgingPanel,
  createJudgingRound,
  deleteJudgingRound,
  disqualifyAssignedEntry,
  disqualifyEntry,
  reinstateEntry,
  updateJudgingPanel,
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

export const AuthRequestError = class AuthRequestError extends Error {
  constructor(readonly status: number) {
    super(`Authentication API returned ${status}`)
  }
}

client.setConfig({ baseUrl: window.location.origin, credentials: "same-origin" })
client.interceptors.request.use(async (request) => {
  request.headers.set("Accept-Language", getLocale())
  if (["GET", "HEAD", "OPTIONS", "TRACE"].includes(request.method)) return request

  const { data } = await csrf({ cache: "no-store", signal: request.signal, throwOnError: true })
  request.headers.set(data.headerName, data.token)
  return request
})
client.interceptors.response.use((response) => {
  if (!response.ok) throw new AuthRequestError(response.status)
  return response
})
