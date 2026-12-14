// ============================================================================
// NOTIFICACIONES - Logica pura y testeable
// Fuente unica de verdad para calcular que toca regar / pulverizar / chequear.
// Reutiliza calculateWatering, daysUntilDue y mistingDue de lib/plants.ts
// para no duplicar el algoritmo de riego.
// ============================================================================

import {
  calculateWatering,
  daysUntilDue,
  effectiveFreq,
  mistingDue,
  type Plant,
} from "./plants.ts"
import { currentRecoveryStep } from "./protocols.ts"

export type NotificationPlantRow = {
  plant_id: string
  plant_name: string
  plant_status: string
  last_watered_at: string | null
  watering_frequency_days: number | null
  watering_frequency_winter_days: number | null
  watering_days: string | null
  watering_week_interval: number | null
  watering_anchor: string | null
  watering_style: string | null
  pot_diameter_cm: number | null
  drainage: boolean | null
  last_deep_watering_at: string | null
  misting_enabled: boolean | null
  misting_notifications: boolean | null
  misting_frequency_days: number | null
  last_misted_at: string | null
  recovery_check_at: string | null
  recovery_step: number | null
  household_id: string
  household_name: string
  summer_start_month: number | null
  summer_end_month: number | null
  vacation_start: string | null
  vacation_end: string | null
  profile_mute_until: string | null
  profile_last_daily_sent_date: string | null
}

export type PlantAdvice = {
  plant_id: string
  plant_name: string
  kind: "light" | "deep"
  min: number
  max: number
  instruction: string
  due: number | null
  freq: number | null
  needsMisting: boolean
  recoveryDue: boolean
}

export type HouseholdAdvice = {
  household_id: string
  household_name: string
  summerStart: number
  summerEnd: number
  inVacation: boolean
  profile_misting_notifications: boolean
  advices: PlantAdvice[]
}

export type DailyPush = {
  title: string
  body: string
  household_id: string
  household_name: string
  dueCount: number
  deepCount: number
  mistCount: number
  checkCount: number
}

const DEFAULT_SUMMER_START = 5
const DEFAULT_SUMMER_END = 9

export function toPlant(row: NotificationPlantRow): Plant {
  return {
    id: row.plant_id,
    household_id: row.household_id,
    name: row.plant_name,
    species: null,
    location: null,
    watering_frequency_days: row.watering_frequency_days,
    watering_frequency_winter_days: row.watering_frequency_winter_days,
    watering_days: row.watering_days,
    watering_week_interval: row.watering_week_interval,
    watering_anchor: row.watering_anchor,
    last_watered_at: row.last_watered_at,
    status: (row.plant_status ?? "alive") as "alive" | "dead",
    misting_enabled: row.misting_enabled ?? false,
    misting_notifications: row.misting_notifications ?? true,
    notes: null,
    main_photo_path: null,
    care_tips: null,
    acquired_at: null,
    died_at: null,
    pot_diameter_cm: row.pot_diameter_cm,
    has_saucer: false,
    recovery_check_at: row.recovery_check_at,
    recovery_step: row.recovery_step ?? 0,
    recovery_severity: null,
    recovery_started_at: null,
    plant_type: null,
    recovery_kind: null,
    recovery_culprit: null,
    death_cause: null,
    crop_box: null,
    misting_frequency_days: row.misting_frequency_days,
    last_misted_at: row.last_misted_at,
    drainage: row.drainage,
    last_deep_watering_at: row.last_deep_watering_at,
    watering_style: row.watering_style,
    created_at: null,
  }
}

export function buildPlantAdvice(
  plant: Plant,
  today: Date,
  summerStart: number,
  summerEnd: number,
): PlantAdvice {
  const watering = calculateWatering(plant, today, summerStart, summerEnd)
  const due = daysUntilDue(plant, summerStart, summerEnd)
  const freq = effectiveFreq(plant, summerStart, summerEnd)
  const misting = plant.misting_enabled ? mistingDue(plant, summerStart, summerEnd) : false

  let recoveryDue = false
  try {
    const rec = currentRecoveryStep(plant as any)
    if (rec && rec.isDueToday) recoveryDue = true
  } catch {
    recoveryDue = false
  }

  return {
    plant_id: plant.id,
    plant_name: plant.name,
    kind: watering?.kind ?? "light",
    min: watering?.min ?? 0,
    max: watering?.max ?? 0,
    instruction: watering?.instruction ?? "",
    due,
    freq,
    needsMisting: misting,
    recoveryDue,
  }
}

export function isVacation(
  vacationStart: string | null,
  vacationEnd: string | null,
  todayStr: string,
): boolean {
  if (!vacationStart || !vacationEnd) return false
  return todayStr >= vacationStart && todayStr <= vacationEnd
}

export function collectNotifications(
  rows: NotificationPlantRow[],
  today: Date,
): HouseholdAdvice[] {
  const todayStr = today.toISOString().slice(0, 10)
  const byHousehold = new Map<string, HouseholdAdvice>()

  for (const row of rows) {
    const summerStart = row.summer_start_month ?? DEFAULT_SUMMER_START
    const summerEnd = row.summer_end_month ?? DEFAULT_SUMMER_END

    let ha = byHousehold.get(row.household_id)
    if (!ha) {
      ha = {
        household_id: row.household_id,
        household_name: row.household_name,
        summerStart,
        summerEnd,
        inVacation: isVacation(row.vacation_start, row.vacation_end, todayStr),
        profile_misting_notifications: row.misting_notifications ?? true,
        advices: [],
      }
      byHousehold.set(row.household_id, ha)
    }

    const plant = toPlant(row)
    const advice = buildPlantAdvice(plant, today, summerStart, summerEnd)
    ha.advices.push(advice)
  }

  return Array.from(byHousehold.values())
}

export function buildDailyPush(ha: HouseholdAdvice): DailyPush | null {
  if (ha.inVacation) return null

  const due = ha.advices.filter(a => a.due !== null && a.due <= 0)
  const checks = ha.advices.filter(a => a.recoveryDue)
  const mist = ha.profile_misting_notifications
    ? ha.advices.filter(a => a.needsMisting)
    : []

  if (due.length === 0 && checks.length === 0 && mist.length === 0) return null

  const deepCount = due.filter(a => a.kind === "deep").length
  const dueTxt = due.slice(0, 5).map(a => a.plant_name).join(", ") + (due.length > 5 ? "…" : "")
  const checksTxt =
    checks.length > 0 ? "🩺 Chequeos: " + checks.slice(0, 3).map(a => a.plant_name).join(", ") : ""
  const mistTxt =
    mist.length > 0 ? "🌫️ Pulverizar: " + mist.slice(0, 5).map(a => a.plant_name).join(", ") + (mist.length > 5 ? "…" : "") : ""

  let title: string
  if (due.length === 0 && checks.length === 0 && mist.length > 0) {
    title = `🌫️ ${ha.household_name}: toca pulverizar`
  } else if (due.length > 0 && mist.length > 0) {
    title = `💧+🌫️ ${ha.household_name}: riego y pulverizado`
  } else if (due.length === 0 && mist.length === 0 && checks.length > 0) {
    title = `🩺 ${ha.household_name}: chequeo de recuperación`
  } else {
    const deepSuffix = deepCount > 0 ? " 🚿" : ""
    title = `🌿 ${ha.household_name}: toca regar${deepSuffix}`
  }

  const body = [dueTxt, checksTxt, mistTxt].filter(Boolean).join(" · ")

  return {
    title,
    body,
    household_id: ha.household_id,
    household_name: ha.household_name,
    dueCount: due.length,
    deepCount,
    mistCount: mist.length,
    checkCount: checks.length,
  }
}

export function defaultSummer(): { start: number; end: number } {
  return { start: DEFAULT_SUMMER_START, end: DEFAULT_SUMMER_END }
}
