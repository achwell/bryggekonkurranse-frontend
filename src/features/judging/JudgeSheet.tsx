import { useState } from "react"

import type {
  CompletedJudgeSheet,
  JudgeQualification,
  JudgeSheet,
  SampleBody,
  SampleCarbonation,
  SampleClarity,
  SampleColor,
  SampleContainer,
  SampleFill,
  StyleProfileData,
} from "@/api/generated"
import { t } from "@/i18n/messages"
import { formatDate } from "@/shared/formatDate"
import { inputBox, InputError, textValue } from "@/shared/forms/EditDialog"
import { FieldLabel } from "@/shared/forms/FieldLabel"

import { qualificationLabels } from "./judgeQualifications"

const containerLabels: Record<SampleContainer, string> = {
  GLASS_BOTTLE: t("glassBottle"),
  PET_BOTTLE: t("petBottle"),
  CAN: t("can"),
}
const fillLabels: Record<SampleFill, string> = {
  LOW: t("lowLevel"),
  NORMAL: t("normal"),
  HIGH: t("high"),
  TO_TOP: t("filledToTheTop"),
}
const colorLabels: Record<SampleColor, string> = {
  LIGHT_STRAW: t("paleStraw"),
  STRAW: t("straw"),
  GOLD: t("golden"),
  AMBER: t("amber"),
  COPPER: t("copper"),
  DARK_COPPER: t("darkCopper"),
  RED_BROWN: t("reddishBrownBrown"),
  DARK_BROWN: t("darkReddishBrownDarkBrown"),
  BROWN_BLACK: t("redBlackBrownBlack"),
  BLACK: t("black"),
  PINK: t("pink"),
  RED: t("red"),
}
const clarityLabels: Record<SampleClarity, string> = {
  CLEAR: t("clear"),
  SLIGHT_HAZE: t("slightHaze"),
  MODERATE_HAZE: t("moderateHaze"),
  HEAVY_HAZE: t("heavyHaze"),
  OPAQUE: t("opaque"),
}
const bodyLabels: Record<SampleBody, string> = { LIGHT: t("light"), MEDIUM: t("medium"), FULL: t("full") }
const carbonationLabels: Record<SampleCarbonation, string> = {
  FLAT: t("flat"),
  LOW: t("lowLevel"),
  MEDIUM: t("mediumLevel"),
  HIGH: t("high"),
  OVERCARBONATED: t("overCarbonated"),
}

const criteria = [
  {
    key: "aroma",
    label: t("aromaBouquet"),
    maximum: 15,
    prompt: t("describeMaltHopsEstersPhenolsAndOtherAromas"),
  },
  { key: "appearance", label: t("appearance"), maximum: 5, prompt: t("describeTheColorAndTextureOfTheFoam") },
  { key: "flavor", label: t("flavor"), maximum: 25, prompt: t("describeMaltHopsBalanceAndAftertaste") },
  {
    key: "mouthfeel",
    label: t("mouthfeel"),
    maximum: 5,
    prompt: t("commentOnAstringencyAndAlcoholWarmthAmongOtherThings"),
  },
] as const

export const readJudgeSheet = (form: FormData): JudgeSheet => {
  const readCriterion = (key: (typeof criteria)[number]["key"]) => {
    const criterion = criteria.find((item) => item.key === key)!
    const description = textValue(form, `${key}Description`)
    if (!description)
      throw new InputError(t("criterionCommentRequired", { criterion: criterion.label.toLocaleLowerCase() }))
    const score = Number(textValue(form, `${key}Score`))
    const deduction = textValue(form, `${key}Deduction`)
    const requiresDeduction = key === "aroma" || key === "flavor"
    if (requiresDeduction && score < criterion.maximum && !deduction) {
      throw new InputError(t("criterionDeductionRequired", { criterion: criterion.label.toLocaleLowerCase() }))
    }
    return { score, description, deduction: deduction || null }
  }
  return {
    qualification: textValue(form, "qualification") as JudgeQualification,
    container: textValue(form, "container") as SampleContainer,
    fill: textValue(form, "fill") as SampleFill,
    containerComment: textValue(form, "containerComment") || null,
    aroma: readCriterion("aroma"),
    appearance: readCriterion("appearance"),
    color: textValue(form, "color") as SampleColor,
    clarity: textValue(form, "clarity") as SampleClarity,
    particles: form.has("particles"),
    flavor: readCriterion("flavor"),
    mouthfeel: readCriterion("mouthfeel"),
    body: textValue(form, "body") as SampleBody,
    carbonation: textValue(form, "carbonation") as SampleCarbonation,
  }
}

const selectField = (name: string, label: string, labels: Record<string, string>, value?: string) => (
  <label>
    <FieldLabel required>{label}</FieldLabel>
    <select name={name} className={inputBox} defaultValue={value ?? ""} required>
      <option value="">{t("select")}</option>
      {Object.entries(labels).map(([key, text]) => (
        <option key={key} value={key}>
          {text}
        </option>
      ))}
    </select>
  </label>
)

const commentField = (
  name: string,
  label: string,
  value?: string | null,
  required = false,
  guidance?: string | null,
  source?: string | null,
) => (
  <div className="grid gap-1">
    <label htmlFor={`judge-${name}`}>
      <FieldLabel required={required}>{label}</FieldLabel>
    </label>
    {guidance?.trim() && (
      <details className="mt-3 mb-2 rounded-lg border border-harbor-200 bg-harbor-50/50 px-3 py-2 text-sm">
        <summary className="cursor-pointer font-medium text-slate-600" id={`${name}-style-guidance`}>
          {t("beerStyleDescription")}
          {source && ` · ${source}`}
        </summary>
        <p className="mt-2 break-words whitespace-pre-wrap text-harbor-800">{guidance.trim()}</p>
      </details>
    )}
    <textarea
      id={`judge-${name}`}
      name={name}
      aria-describedby={guidance?.trim() ? `${name}-style-guidance` : undefined}
      className={inputBox}
      rows={3}
      maxLength={8000}
      required={required}
      defaultValue={value ?? ""}
    />
  </div>
)

const group = "grid gap-3 rounded-xl border border-harbor-200 p-3"

export const JudgeSheetGuide = () => (
  <aside
    aria-label={t("judgingGuide")}
    className="grid min-w-0 gap-3 self-start lg:sticky lg:top-0 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto"
  >
    <details className={group}>
      <summary className="cursor-pointer font-semibold">{t("intensityTermsForAromaAndFlavor")}</summary>
      <dl className="mt-2 grid gap-1 text-sm">
        {[
          [t("none"), t("belowTheDetectionThreshold")],
          [t("low"), t("barelyDetectable")],
          [t("noticeable"), t("clearEnoughToInfluenceTheAromaOrFlavor")],
          [t("distinct"), t("playsAnImportantRoleInTheAromaOrFlavor")],
          [t("strong"), t("aDefiningPartOfTheAromaOrFlavor")],
          [t("dominant"), t("masksOtherAromasOrFlavors")],
        ].map(([term, meaning]) => (
          <div key={term}>
            <dt className="font-semibold">{term}</dt>
            <dd>{meaning}</dd>
          </div>
        ))}
      </dl>
    </details>
    <details className={group}>
      <summary className="cursor-pointer font-semibold">{t("glossary")}</summary>
      <dl className="mt-2 grid gap-1 text-sm">
        {[
          [t("acetaldehyde"), t("greenApplesOftenAYeastByProduct")],
          [t("alcohol"), t("ethanolAndHigherAlcoholsMayFeelWarming")],
          [t("astringent"), t("aDryingPuckeringMouthfeel")],
          [t("diacetyl"), t("butterOrButterscotchMayComeFromYeastOrInfection")],
          [t("dms"), t("aSweetCornOrCabbageCharacter")],
          [t("phenolic"), t("forExampleMedicinalPlasticSmokeOrClove")],
          [t("esters"), t("fruitNotesSuchAsBananaPearOrTropicalFruit")],
          [t("yeast"), t("characterFromYeastInTheBeerOrFromBroken")],
          [t("chlorophenolic"), t("medicinalCharacterThatCanAriseFromAReactionBetween")],
          [t("lightstruck"), t("aSkunkyCharacterCausedByExposureToLight")],
          [t("solvent"), t("acetoneOrPaintThinnerNotesForExampleFromHigher")],
          [t("metallic"), t("notesOfCoinsTinOrBlood")],
          [t("oxidized"), t("forExampleWetCardboardStaleNotesOrSherry")],
          [t("salty"), t("mayBeCausedByExcessiveSaltsInTheBrewing")],
          [t("sourOrTart"), t("notesOfLemonVinegarOrLacticAcidForExample")],
          [t("sulfur"), t("forExampleRottenEggsOrStruckMatches")],
        ].map(([term, meaning]) => (
          <div key={term}>
            <dt className="font-semibold">{term}</dt>
            <dd>{meaning}</dd>
          </div>
        ))}
      </dl>
    </details>
    <details className={group}>
      <summary className="cursor-pointer font-semibold">{t("scoreGuide")}</summary>
      <ul className="mt-2 grid gap-1 text-sm">
        <li>{t("score4450ExceptionallyStyleAccurate")}</li>
        <li>{t("score3543StyleAccurate")}</li>
        <li>{t("score2834AcceptableButNeedsImprovement")}</li>
        <li>{t("score2027PoorStyleAccuracy")}</li>
        <li>{t("score019ProblematicOrDefective")}</li>
      </ul>
    </details>
  </aside>
)

export const JudgeSheetFields = ({
  sheet,
  styleProfile,
  styleProfileSource,
}: {
  sheet?: CompletedJudgeSheet | null
  styleProfile?: StyleProfileData | null
  styleProfileSource?: string | null
}) => {
  const saved = sheet?.assessment
  const [scores, setScores] = useState(() => criteria.map(({ key }) => saved?.[key].score?.toString() ?? ""))
  const total = scores.every(Boolean) ? scores.reduce((sum, score) => sum + Number(score), 0) : null
  return (
    <>
      <fieldset className={group}>
        <legend className="px-1 font-semibold">{t("container")}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {selectField("container", t("type"), containerLabels, saved?.container)}
          {selectField("fill", t("fillLevel"), fillLabels, saved?.fill)}
        </div>
        {commentField("containerComment", t("commentOnDefects"), saved?.containerComment)}
      </fieldset>
      <p className="hint">{t("giveConstructiveCommentsForEveryCriterionAndExplainAny")}</p>
      {criteria.map(({ key, label, maximum, prompt }, index) => (
        <fieldset key={key} className={group}>
          <legend className="px-1 font-semibold">{t("criterionPoints", { criterion: label, maximum })}</legend>
          {key === "appearance" && (
            <div className="grid items-start gap-3 sm:grid-cols-2">
              {selectField("color", t("color"), colorLabels, saved?.color)}
              <div className="grid gap-1">
                {selectField("clarity", t("clarity"), clarityLabels, saved?.clarity)}
                <label className="inline-flex! min-h-8 w-fit cursor-pointer flex-nowrap items-center gap-2">
                  {t("particles")}{" "}
                  <input
                    type="checkbox"
                    name="particles"
                    className="size-4! min-h-0! shrink-0 p-0!"
                    defaultChecked={saved?.particles}
                  />
                </label>
              </div>
            </div>
          )}
          {key === "mouthfeel" && (
            <div className="grid gap-3 sm:grid-cols-2">
              {selectField("body", t("body"), bodyLabels, saved?.body)}
              {selectField("carbonation", t("carbonation"), carbonationLabels, saved?.carbonation)}
            </div>
          )}
          {commentField(
            `${key}Description`,
            prompt,
            saved?.[key].description,
            true,
            styleProfile?.[key === "appearance" ? "look" : key],
            styleProfileSource,
          )}
          <label className="max-w-48">
            <FieldLabel required>{t("scoreRange", { maximum })}</FieldLabel>
            <input
              name={`${key}Score`}
              type="number"
              min="0"
              max={maximum}
              step="1"
              required
              value={scores[index]}
              onChange={(event) => {
                const value = event.target.value
                setScores((previous) => previous.map((score, i) => (i === index ? value : score)))
              }}
            />
          </label>
          {(key === "aroma" || key === "flavor") &&
            commentField(
              `${key}Deduction`,
              t("reasonForDeduction"),
              saved?.[key].deduction,
              scores[index] !== "" && Number(scores[index]) < maximum,
            )}
        </fieldset>
      ))}
      <output className="font-semibold">
        {t("totalScoreValue", { score: total === null ? "–" : total, maximum: 50 })}
      </output>
    </>
  )
}

export const JudgeSheetSummary = ({ sheet }: { sheet: CompletedJudgeSheet }) => {
  const s = sheet.assessment
  return (
    <details className="mt-2 rounded-lg border border-harbor-200 p-3 text-sm">
      <summary className="cursor-pointer font-semibold">
        {t("judgingSheetDate", { date: formatDate(sheet.date) })}
      </summary>
      <dl className="mt-2 grid gap-3">
        <div>
          <dt className="font-semibold">{t("judgeQualification")}</dt>
          <dd>{qualificationLabels[s.qualification]}</dd>
        </div>
        <div>
          <dt className="font-semibold">{t("container")}</dt>
          <dd>
            {containerLabels[s.container]} · {fillLabels[s.fill]}
          </dd>
          {s.containerComment && <dd className="whitespace-pre-wrap">{s.containerComment}</dd>}
        </div>
        {criteria.map(({ key, label, maximum }) => (
          <div key={key}>
            <dt className="font-semibold">
              {t("criterionScore", { criterion: label, score: s[key].score ?? "", maximum })}
            </dt>
            {key === "appearance" && (
              <dd>
                {colorLabels[s.color]} · {clarityLabels[s.clarity]}
                {s.particles && ` · ${t("particles")}`}
              </dd>
            )}
            {key === "mouthfeel" && (
              <dd>
                {t("bodyAndCarbonation", {
                  body: bodyLabels[s.body].toLowerCase(),
                  carbonation: carbonationLabels[s.carbonation].toLowerCase(),
                })}
              </dd>
            )}
            <dd className="break-words whitespace-pre-wrap">{s[key].description}</dd>
            {(key === "aroma" || key === "flavor") && s[key].deduction && (
              <dd className="break-words whitespace-pre-wrap">
                <strong>{t("reasonForDeduction")} </strong>
                {s[key].deduction}
              </dd>
            )}
          </div>
        ))}
      </dl>
    </details>
  )
}
