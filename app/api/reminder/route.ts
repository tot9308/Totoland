import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import webpush from "web-push"
import { collectNotifications, buildDailyPush, defaultSummer, type DailyPush } from "@/lib/notifications"
function initVapid() {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:admin@totoland.local",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  )
}
function todayMadrid(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date())
}
function currentMadridMinute(): { hour: number; minute: number } {
  const now = new Date()
  const tf = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now)
  const hour = Number(tf.find(p => p.type === "hour")!.value)
  const minute = Math.floor(Number(tf.find(p => p.type === "minute")!.value) / 5) * 5
  return { hour, minute }
}
async function sendPush(admin: any, userId: string | null, payload: any, muted: Set<string>): Promise<boolean> {
  if (!userId || muted.has(userId)) return false
  const { data: subs } = await admin
    .from("push_subscriptions").select("subscription").eq("user_id", userId)
  let ok = false
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification(s.subscription, JSON.stringify(payload))
      ok = true
    } catch (err: any) {
      if (err?.statusCode === 410 || err?.statusCode === 404) {
        try {
          await admin.from("push_subscriptions").delete().eq("id", s.id)
        } catch {}
      }
      console.error("PUSH FAIL for user", userId, ":", err?.message || err, "statusCode:", err?.statusCode)
    }
  }
  return ok
}
export async function POST(req: Request) {
  if (req.headers.get("x-cron-secret") !== process.env.CRON_SECRET)
    return NextResponse.json({ error: "forbidden" }, { status: 403 })
  initVapid()
  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
  const now = new Date()
  const todayStr = todayMadrid()
  const { hour, minute } = currentMadridMinute()
  let sentCount = 0
  const reasons: string[] = []
  const { data: mutedRows } = await admin.from("profiles")
    .select("id").gt("mute_until", now.toISOString())
  const muted = new Set<string>((mutedRows ?? []).map((m: any) => m.id))
  // ---------- 1) Recordatorios pospuestos que tocan en esta hora ----------
  const { data: scheduled } = await admin
    .from("scheduled_notifications")
    .select("*")
    .eq("status", "pending")
    .lte("scheduled_at", now.toISOString())
  for (const s of scheduled ?? []) {
    const ok = await sendPush(admin, s.user_id, {
      title: s.title, body: s.body, tag: `sched-${s.id}`,
    }, muted)
    if (ok) sentCount++
    await admin.from("scheduled_notifications")
      .update({ status: ok ? "sent" : "failed" }).eq("id", s.id)
  }
  // ---------- 2) Recordatorios personalizados que han vencido ----------
  const { data: customs } = await admin
    .from("custom_reminders")
    .select("*")
    .eq("active", true)
    .lte("next_run_at", now.toISOString())
  for (const c of customs ?? []) {
    const { data: members } = await admin
      .from("household_members").select("user_id").eq("household_id", c.household_id)
    for (const m of members ?? []) {
      const ok = await sendPush(admin, m.user_id, {
        title: "\ud83d\udc55 Recordatorio: " + c.title,
        body: "Toca hacerlo hoy.",
        tag: `custom-${c.id}`,
      }, muted)
      if (ok) sentCount++
    }
    if (c.recurrence === "once") {
      await admin.from("custom_reminders").update({ active: false }).eq("id", c.id)
    } else {
      const days = c.recurrence === "daily" ? 1 : c.recurrence === "weekly" ? 7 : c.recurrence === "biweekly" ? 14 : 30
      const next = new Date(new Date(c.next_run_at).getTime() + days * 86400000)
      await admin.from("custom_reminders").update({ next_run_at: next.toISOString() }).eq("id", c.id)
    }
  }
  // ---------- 3) Recordatorio diario POR USUARIO a su hora ----------
  //    Usa la funcion SQL notification_plants_for_user para traer todas las
  //    plantas vivas del usuario en UNA query (sin N+1).
  const { data: profs } = await admin.from("profiles")
    .select("id, reminder_time, last_daily_sent_date")
  for (const pr of profs ?? []) {
    const hhmm = pr.reminder_time ?? "08:00"
    const [rh, rm] = hhmm.split(":").map(Number)
    const targetMM = Math.floor(rm / 5) * 5
    const dueNow = hour > rh || (hour === rh && minute >= targetMM)
    const alreadySent = pr.last_daily_sent_date === todayStr
    if (!dueNow || alreadySent) continue
    if (muted.has(pr.id)) { reasons.push(`u=${pr.id.slice(0,8)} muted`); continue }
    const { data: subsRows } = await admin.from("push_subscriptions")
      .select("id").eq("user_id", pr.id)
    if ((subsRows ?? []).length === 0) continue
    // UNA query: todas las plantas vivas del usuario con info de household y perfil
    const { data: rows, error: rpcError } = await admin
      .rpc("notification_plants_for_user", { p_user_id: pr.id })
    if (rpcError) {
      reasons.push(`u=${pr.id.slice(0,8)} rpc_error=${rpcError.message}`)
      continue
    }
    const householdAdvices = collectNotifications(rows ?? [], now)
    let userSent = false
    for (const ha of householdAdvices) {
      const push = buildDailyPush(ha)
      if (!push) continue
      const ok = await sendPush(admin, pr.id, {
        title: push.title,
        body: push.body,
        tag: `daily-${pr.id}-${ha.household_id}`,
        actions: [
          { action: "postpone-2", title: "Posponer 2h" },
          { action: "postpone-4", title: "Posponer 4h" },
          { action: "postpone-6", title: "Posponer 6h" },
        ],
        data: { household_id: ha.household_id },
      }, muted)
      reasons.push(`u=${pr.id.slice(0,8)} casa=${ha.household_name} due=${push.dueCount} deep=${push.deepCount} mist=${push.mistCount} checks=${push.checkCount} sent=${ok}`)
      if (ok) { sentCount++; userSent = true }
    }
    if (userSent) {
      await admin.from("profiles")
        .update({ last_daily_sent_date: todayStr })
        .eq("id", pr.id)
    }
  }
  console.log("[reminder] run", todayStr, `${hour}:${String(minute).padStart(2,"0")}`, "sent:", sentCount, "|", reasons.join(" | "))
  return NextResponse.json({ sent: sentCount })
}
