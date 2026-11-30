import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { healthLevel, type Plant } from "@/lib/plants"

export async function POST(req: Request) {
  if (req.headers.get("x-cron-secret") !== process.env.CRON_SECRET)
    return NextResponse.json({ error: "forbidden" }, { status: 403 })

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const now = new Date()
  const today = now.toISOString().slice(0, 10)

  let processed = 0
  const errors: string[] = []

  const { data: houses } = await admin
    .from("households")
    .select("id, summer_start_month, summer_end_month")

  for (const h of houses ?? []) {
    const { data: pls } = await admin
      .from("plants")
      .select("*")
      .eq("household_id", h.id)
      .neq("status", "dead")

    for (const p of pls ?? []) {
      const plant = p as Plant
      const { data: lastObs } = await admin
        .from("care_events")
        .select("health, occurred_at")
        .eq("plant_id", plant.id)
        .not("health", "is", null)
        .order("occurred_at", { ascending: false })
        .limit(1)

      const objective = healthLevel(
        plant,
        h.summer_start_month ?? 5,
        h.summer_end_month ?? 9
      )

      let lvl: number
      if (objective === 2) {
        lvl = 2
      } else if (lastObs && lastObs.length) {
        lvl = lastObs[0].health === "green" ? 0 : lastObs[0].health === "yellow" ? 1 : 2
      } else {
        lvl = objective
      }

      const { error } = await admin
        .from("health_snapshots")
        .upsert(
          { plant_id: plant.id, day: today, level: lvl },
          { onConflict: "plant_id,day" }
        )

      if (error) {
        errors.push(`plant=${plant.id}: ${error.message}`)
      } else {
        processed++
      }
    }
  }

  console.log("[snapshot] run", today, "processed:", processed, "errors:", errors.length)
  if (errors.length) console.error("[snapshot] errors:", errors.join(" | "))

  return NextResponse.json({ processed, errors: errors.length })
}