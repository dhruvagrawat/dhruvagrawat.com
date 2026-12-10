"use client"

import { useRef } from "react"

/** Rotary knob: drag up/down (hold Shift for fine), arrow keys, double-click to reset. */
export function Knob({
  label,
  value,
  min = -1,
  max = 1,
  reset = 0,
  color = "#22d3ee",
  bipolar = false,
  size = 52,
  onChange,
  format,
}: {
  label: string
  value: number
  min?: number
  max?: number
  reset?: number
  color?: string
  bipolar?: boolean
  size?: number
  onChange: (v: number) => void
  format?: (v: number) => string
}) {
  const drag = useRef<{ y: number; v: number } | null>(null)
  const clamp = (v: number) => Math.min(max, Math.max(min, v))
  const k = (value - min) / (max - min)
  const a0 = -135
  const a = a0 + k * 270
  const r = size / 2 - 5
  const c = size / 2
  const pt = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180
    return [c + r * Math.cos(rad), c + r * Math.sin(rad)]
  }
  const arc = (from: number, to: number) => {
    const [x1, y1] = pt(from)
    const [x2, y2] = pt(to)
    return `M ${x1} ${y1} A ${r} ${r} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${to > from ? 1 : 0} ${x2} ${y2}`
  }
  const zeroAngle = bipolar ? 0 : a0
  return (
    <div className="flex select-none flex-col items-center gap-1">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Number(value.toFixed(2))}
        className="cursor-ns-resize rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        style={{ width: size, height: size, touchAction: "none" }}
        onPointerDown={(e) => {
          ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
          drag.current = { y: e.clientY, v: value }
        }}
        onPointerMove={(e) => {
          if (!drag.current) return
          const dy = drag.current.y - e.clientY
          onChange(clamp(drag.current.v + ((max - min) * dy) / (e.shiftKey ? 600 : 160)))
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={() => onChange(reset)}
        onKeyDown={(e) => {
          const step = (max - min) / (e.shiftKey ? 100 : 20)
          if (e.key === "ArrowUp" || e.key === "ArrowRight") onChange(clamp(value + step))
          else if (e.key === "ArrowDown" || e.key === "ArrowLeft") onChange(clamp(value - step))
          else return
          e.preventDefault()
        }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle cx={c} cy={c} r={r - 6} fill="#0c0a14" stroke="rgba(255,255,255,.12)" />
          <path d={arc(a0, 135)} stroke="rgba(255,255,255,.12)" strokeWidth="3" fill="none" strokeLinecap="round" />
          {Math.abs(a - zeroAngle) > 0.5 && (
            <path
              d={arc(Math.min(zeroAngle, a), Math.max(zeroAngle, a))}
              stroke={color}
              strokeWidth="3"
              fill="none"
              strokeLinecap="round"
              style={{ filter: `drop-shadow(0 0 4px ${color})` }}
            />
          )}
          <line
            x1={c}
            y1={c}
            x2={c + (r - 9) * Math.cos(((a - 90) * Math.PI) / 180)}
            y2={c + (r - 9) * Math.sin(((a - 90) * Math.PI) / 180)}
            stroke="#fff"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/55">{format ? format(value) : label}</span>
    </div>
  )
}

/** Vertical channel fader. */
export function Fader({ label, value, onChange, color = "#22d3ee", height = 120 }: { label: string; value: number; onChange: (v: number) => void; color?: string; height?: number }) {
  return (
    <label className="flex flex-col items-center gap-2">
      <input
        type="range"
        min={0}
        max={1}
        step={0.005}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(+e.target.value)}
        className="edm-fader"
        style={{ height, ["--c" as string]: color, ["--v" as string]: `${value * 100}%` }}
      />
      <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/55">{label}</span>
    </label>
  )
}

/** Peak meter (0..1), 12 segments. */
export function Meter({ level, vertical = true }: { level: number; vertical?: boolean }) {
  const segs = 12
  const lit = Math.round(level * segs)
  return (
    <div className={`flex gap-[3px] ${vertical ? "flex-col-reverse" : ""}`} aria-hidden>
      {Array.from({ length: segs }, (_, i) => (
        <span
          key={i}
          className="block rounded-[2px] transition-opacity duration-75"
          style={{
            width: vertical ? 8 : 10,
            height: vertical ? 6 : 8,
            background: i >= 10 ? "#ff3b5c" : i >= 7 ? "#facc15" : "#34d399",
            opacity: i < lit ? 1 : 0.12,
            boxShadow: i < lit ? `0 0 6px ${i >= 10 ? "#ff3b5c" : i >= 7 ? "#facc15" : "#34d399"}` : "none",
          }}
        />
      ))}
    </div>
  )
}
