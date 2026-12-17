// ============================================================================
// TESTS PARA LIB/NOTIFICATIONS.TS
// Ejecutar con: node lib/notifications.test.ts
// ============================================================================

import {
  collectNotifications,
  buildDailyPush,
  buildPlantAdvice,
  isVacation,
  type PlantAdvice,
  type HouseholdAdvice,
  type DailyPush,
  type NotificationPlantRow,
} from "./notifications.ts"
import type { Plant } from "./plants"

function makePlant(over: Partial<Plant> = {}): Plant {
  return {
    id: "p1",
    household_id: "h1",
    name: "Test",
    species: null,
    location: null,
    watering_frequency_days: 7,
    watering_frequency_winter_days: null,
    watering_days: null,
    watering_week_interval: null,
    watering_anchor: null,
    last_watered_at: null,
    status: "alive",
    misting_enabled: false,
    misting_notifications: null,
    notes: null,
    main_photo_path: null,
    care_tips: null,
    acquired_at: null,
    died_at: null,
    pot_diameter_cm: 14,
    has_saucer: false,
    recovery_check_at: null,
    recovery_step: 0,
    recovery_severity: null,
    recovery_started_at: null,
    plant_type: null,
    recovery_kind: null,
    recovery_culprit: null,
    death_cause: null,
    crop_box: null,
    misting_frequency_days: null,
    last_misted_at: null,
    drainage: true,
    last_deep_watering_at: null,
    watering_style: null,
    created_at: null,
    ...over,
  }
}

let passed = 0
let failed = 0

function test(name: string, fn: () => void) {
  try { fn(); passed++; console.log("OK   " + name) }
  catch (e: any) { failed++; console.log("FAIL " + name + ": " + e.message) }
}

function assert(cond: boolean, msg: string) { if (!cond) throw new Error(msg) }
function assertEqual(actual: any, expected: any, msg: string) {
  if (actual !== expected) throw new Error(msg + ": esperado " + JSON.stringify(expected) + ", obtenido " + JSON.stringify(actual))
}

// === isVacation ===
test("isVacation: sin fechas -> false", () => {
  assertEqual(isVacation(null, null, "2026-06-15"), false, "sin fechas")
  assertEqual(isVacation(null, "2026-07-01", "2026-06-15"), false, "sin inicio")
  assertEqual(isVacation("2026-06-01", null, "2026-06-15"), false, "sin fin")
})

test("isVacation: dentro del rango -> true", () => {
  assertEqual(isVacation("2026-06-01", "2026-06-30", "2026-06-15"), true, "dentro")
})

test("isVacation: fuera del rango -> false", () => {
  assertEqual(isVacation("2026-06-01", "2026-06-30", "2026-07-05"), false, "después")
  assertEqual(isVacation("2026-06-01", "2026-06-30", "2026-05-20"), false, "antes")
})

test("isVacation: en los bordes -> true", () => {
  assertEqual(isVacation("2026-06-01", "2026-06-30", "2026-06-01"), true, "borde inicio")
  assertEqual(isVacation("2026-06-01", "2026-06-30", "2026-06-30"), true, "borde fin")
})

// === buildPlantAdvice ===
test("buildPlantAdvice: verano, hace 1 mes -> deep", () => {
  const plant = makePlant({ watering_style: "C", drainage: true, last_deep_watering_at: "2026-07-01" })
  const advice = buildPlantAdvice(plant, new Date("2026-08-15"), 5, 9)
  assertEqual(advice.kind, "deep", "verano 1 mes -> deep")
})

test("buildPlantAdvice: invierno, hace 1 mes -> light", () => {
  const plant = makePlant({ watering_style: "C", drainage: true, last_deep_watering_at: "2025-12-01" })
  const advice = buildPlantAdvice(plant, new Date("2026-01-15"), 5, 9)
  assertEqual(advice.kind, "light", "invierno 1 mes -> light")
})

test("buildPlantAdvice: invierno, hace 2 meses -> deep", () => {
  const plant = makePlant({ watering_style: "C", drainage: true, last_deep_watering_at: "2025-11-01" })
  const advice = buildPlantAdvice(plant, new Date("2026-01-15"), 5, 9)
  assertEqual(advice.kind, "deep", "invierno 2 meses -> deep")
})

test("buildPlantAdvice: sin drenaje -> light", () => {
  const plant = makePlant({ watering_style: "C", drainage: false, last_deep_watering_at: "2026-07-01" })
  const advice = buildPlantAdvice(plant, new Date("2026-08-15"), 5, 9)
  assertEqual(advice.kind, "light", "sin drenaje -> light")
})

test("buildPlantAdvice: suculenta -> light", () => {
  const plant = makePlant({ watering_style: "A", drainage: true, last_deep_watering_at: "2026-07-01" })
  const advice = buildPlantAdvice(plant, new Date("2026-08-15"), 5, 9)
  assertEqual(advice.kind, "light", "suculenta -> light")
})

function makeRow(over: Partial<NotificationPlantRow> = {}): NotificationPlantRow {
  return {
    plant_id: "p1", plant_name: "Planta 1", plant_status: "alive", last_watered_at: null,
    watering_frequency_days: 7, watering_frequency_winter_days: null, watering_days: null,
    watering_week_interval: null, watering_anchor: null, watering_style: null,
    pot_diameter_cm: 14, drainage: true, last_deep_watering_at: null,
    misting_enabled: false, misting_notifications: null, misting_frequency_days: null, last_misted_at: null,
    recovery_check_at: null, recovery_step: 0,
    household_id: "h1", household_name: "Casa 1", summer_start_month: 5, summer_end_month: 9,
    vacation_start: null, vacation_end: null,
    profile_mute_until: null, profile_last_daily_sent_date: null,
    ...over,
  }
}

test("collectNotifications: agrupa por household", () => {
  const rows: NotificationPlantRow[] = [
    makeRow({ plant_id: "p1", plant_name: "Planta 1", household_id: "h1", household_name: "Casa 1" }),
    makeRow({ plant_id: "p2", plant_name: "Planta 2", household_id: "h2", household_name: "Casa 2" }),
  ]
  const today = new Date("2026-08-15")
  const result = collectNotifications(rows, today)
  assertEqual(result.length, 2, "2 hogares")
  assertEqual(result[0].household_id, "h1", "h1 primero")
  assertEqual(result[1].household_id, "h2", "h2 segundo")
  assertEqual(result[0].advices.length, 1, "1 planta en h1")
  assertEqual(result[1].advices.length, 1, "1 planta en h2")
})

test("collectNotifications: misma casa agrupa múltiples plantas", () => {
  const rows: NotificationPlantRow[] = [
    makeRow({ plant_id: "p1", plant_name: "Planta 1", household_id: "h1", household_name: "Casa 1" }),
    makeRow({ plant_id: "p2", plant_name: "Planta 2", household_id: "h1", household_name: "Casa 1" }),
  ]
  const today = new Date("2026-08-15")
  const result = collectNotifications(rows, today)
  assertEqual(result.length, 1, "1 hogar")
  assertEqual(result[0].advices.length, 2, "2 plantas en h1")
})

test("buildDailyPush: en vacaciones -> null", () => {
  const ha: HouseholdAdvice = { household_id: "h1", household_name: "Casa 1", summerStart: 5, summerEnd: 9, inVacation: true, advices: [], profile_misting_notifications: true }
  assertEqual(buildDailyPush(ha), null, "vacaciones -> null")
})

test("buildDailyPush: sin nada que hacer -> null", () => {
  const ha: HouseholdAdvice = { household_id: "h1", household_name: "Casa 1", summerStart: 5, summerEnd: 9, inVacation: false, advices: [], profile_misting_notifications: true }
  assertEqual(buildDailyPush(ha), null, "sin nada -> null")
})

test("buildDailyPush: riego profundo -> título con 🚿", () => {
  const ha: HouseholdAdvice = {
    household_id: "h1", household_name: "Casa 1", summerStart: 5, summerEnd: 9, inVacation: false, profile_misting_notifications: true,
    advices: [{ plant_id: "p1", plant_name: "Planta 1", kind: "deep", min: 100, max: 150, instruction: "Riega hasta que drene", due: 0, freq: 7, needsMisting: false, recoveryDue: false }],
  }
  const push = buildDailyPush(ha)
  assert(push !== null, "push no null")
  assertEqual(push!.title, "🌿 Casa 1: toca regar 🚿", "título con 🚿")
  assertEqual(push!.deepCount, 1, "deepCount = 1")
})

test("buildDailyPush: riego ligero -> sin 🚿", () => {
  const ha: HouseholdAdvice = {
    household_id: "h1", household_name: "Casa 1", summerStart: 5, summerEnd: 9, inVacation: false, profile_misting_notifications: true,
    advices: [{ plant_id: "p1", plant_name: "Planta 1", kind: "light", min: 30, max: 60, instruction: "Riega con aproximadamente 30–60 ml", due: 0, freq: 7, needsMisting: false, recoveryDue: false }],
  }
  const push = buildDailyPush(ha)
  assert(push !== null, "push no null")
  assertEqual(push!.title, "🌿 Casa 1: toca regar", "título sin 🚿")
  assertEqual(push!.deepCount, 0, "deepCount = 0")
})

console.log("\nRESULTADOS: " + passed + " aprobados, " + failed + " fallidos")
process.exit(failed > 0 ? 1 : 0)
