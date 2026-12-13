ï»¿"use client"

import { useRouter } from "next/navigation"
import { daysUntilDue, effectiveFreq, type Plant, calculateWatering } from "@/lib/plants"
import { useState } from "react"

export default function PlantCard({ plant, onWater, onMist, photoUrl, summerStart, summerEnd, health }: {
  plant: Plant
  onWater: () => void
  onMist: () => void
  health?: string
  photoUrl?: string
  summerStart: number
  summerEnd: number
}) {
  const router = useRouter()
  const due = daysUntilDue(plant, summerStart, summerEnd)
  const freq = effectiveFreq(plant, summerStart, summerEnd)
  const amount = calculateWatering(plant, new Date(), summerStart, summerEnd)
  const [justWatered, setJustWatered] = useState(false)
  const [justMisted, setJustMisted] = useState(false)
  const DIA_NOMBRE = ["domingo", "lunes", "martes", "miÃ©rcoles", "jueves", "viernes", "sÃ¡bado"]

  const overdue = due !== null && due < 0
  const dueSoon = due !== null && due >= 0 && due <= 2

  return (
    <div
      onClick={() => router.push(`/plant/${plant.id}`)}
      className="group relative cursor-pointer overflow-hidden rounded-2xl border border-stone-200/60 bg-[#faf7f0] p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
    >
      {/* Foto */}
      {photoUrl && (
        <div className="mb-3 aspect-[4/5] w-full overflow-hidden rounded-xl">
          <img
            src={photoUrl}
            alt={plant.name}
            className="h-full w-full object-cover"
            style={{
              objectPosition: `${plant.crop_box?.x ?? 50}% ${plant.crop_box?.y ?? 50}%`,
              transform: plant.crop_box ? `scale(${100 / plant.crop_box.width})` : undefined,
              transformOrigin: `${plant.crop_box?.x ?? 50}% ${plant.crop_box?.y ?? 50}%`,
            }}
          />
        </div>
      )}

      {/* Contenido */}
      <div className="mb-3">
        <h3 className="font-serif text-xl font-semibold text-stone-800 leading-tight">
          {health && <span className="mr-1">{health === "green" ? "ð¢Å¸Â¢" : health === "yellow" ? "Ã°Å¸Å¸Â¡" : "Ã°Å¸âÂ´"}</span>}
          {plant.name}
        </h3>
        <p className="mt-0.5 text-xs italic text-stone-500">
          {plant.species ? <em>{plant.species}</em> : <span className="text-stone-400">Ã¢â¬â</span>}
        </p>
        {plant.location && (
          <p className="mt-1 flex items-center gap-1 text-xs text-stone-600">
            <span>Ã°Å¸âÂ</span>{plant.location}
          </p>
        )}
      </div>

      {/* PrÃ³ximo riego */}
      <div className={`mb-3 rounded-lg px-2.5 py-1.5 text-xs ${overdue ? "bg-[#c97b5e]/15 text-[#8a3a1a]" : dueSoon ? "bg-[#efe3c8] text-stone-700" : "bg-stone-100 text-stone-600"}`}>
        {due === null ? (
          <span>Sin riegos registrados</span>
        ) : overdue ? (
          <span className="font-medium">
            Ã¢Å¡Â  Toca regar ÃÂ· {Math.abs(due)} dÃ­a{Math.abs(due) !== 1 ? "s" : ""} de retraso
            {amount?.kind === "deep" && " (profundo)"}
          </span>
        ) : due === 0 ? (
          <span className="font-medium">
            {amount?.kind === "deep" ? "Ã°Å¸Å¡Â¿" : "Ã°Å¸âÂ§"} Toca regar hoy
            {amount?.kind === "deep" && " (profundo)"}
          </span>
        ) : (
          <span>
            {amount?.kind === "deep" ? "Ã°Å¸Å¡Â¿" : "Ã°Å¸âÂ§"} PrÃ³ximo riego{" "}
            {amount?.kind === "deep" ? "profundo" : ""} en <b>{due} dÃ­a{due !== 1 ? "s" : ""}</b>
            {due <= 4 && (
              <span className="font-medium"> ({DIA_NOMBRE[new Date(Date.now() + due * 86400000).getDay()]})</span>
            )}
          </span>
        )}
        {freq && <span className="block text-[10px] opacity-70">cada {freq} d</span>}
        {amount && amount.kind === "light" && (
          <span className="block text-[10px] opacity-70">Ã°Å¸âÂ§ {amount.min}Ã¢â¬â{amount.max} ml</span>
        )}
      </div>

      {/* Botones (no propagan el click de la tarjeta) */}
      <div className="flex gap-2">
        <button
          onClick={(e) => {
            e.stopPropagation()
            onWater()
            setJustWatered(true)
            setTimeout(() => setJustWatered(false), 2000)
          }}
          className={`flex-1 rounded-lg px-2 py-2 text-sm font-medium text-white transition-all ${justWatered ? "scale-95 bg-[#3a5a2a]" : "bg-[#5a7d4a] hover:bg-[#4a6a3a]"}`}
        >
          {justWatered ? "Ã¢Åâ Regado" : "Ã°Å¸âÂ§ Regar"}
        </button>
        {plant.misting_enabled && (
          <button
            onClick={(e) => {
              e.stopPropagation()
              onMist()
              setJustMisted(true)
              setTimeout(() => setJustMisted(false), 2000)
            }}
            className={`flex-1 rounded-lg px-2 py-2 text-sm font-medium text-white transition-all ${justMisted ? "scale-95 bg-[#3a6a80]" : "bg-[#5a8ca6] hover:bg-[#497691]"}`}
          >
            {justMisted ? "Ã¢Åâ Hecho" : "ð«ï¸ Pulverizar"}
          </button>
        )}
      </div>
    </div>
  )
}
