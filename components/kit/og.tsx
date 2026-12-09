import { ImageResponse } from "next/og"
import { DATA } from "@/data/resume"

export const toolOgSize = { width: 1200, height: 630 }

/** Link-preview card for a tool: paper background, category, big name, one-liner, the trust line and the URL. */
export function toolOgImage({ cat, name, desc, path }: { cat: string; name: string; desc: string; path: string }) {
  const big = name.length > 30 ? 74 : name.length > 20 ? 88 : 104
  const host = DATA.url.replace(/^https?:\/\//, "").replace(/\/$/, "")
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "linear-gradient(160deg, #f4f0e7 0%, #e9e2d3 100%)",
          color: "#16181d",
          position: "relative",
        }}
      >
        <div style={{ position: "absolute", right: -120, top: -120, width: 460, height: 460, borderRadius: 9999, background: "rgba(31,94,150,0.06)", display: "flex" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ display: "flex", padding: "10px 22px", borderRadius: 9999, border: "2px solid #1f5e96", color: "#1f5e96", fontSize: 24, letterSpacing: 4, textTransform: "uppercase" }}>{cat}</div>
          <div style={{ display: "flex", fontSize: 24, letterSpacing: 4, textTransform: "uppercase", color: "#6b6f78" }}>Free tool</div>
          <div style={{ display: "flex", marginLeft: "auto", fontSize: 24, color: "#1f5e96" }}>{`${host}${path}`.slice(0, 44)}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ display: "flex", fontSize: big, lineHeight: 1.0, fontWeight: 700, letterSpacing: -2, maxWidth: 1050 }}>{name}</div>
          <div style={{ display: "flex", fontSize: 34, lineHeight: 1.3, color: "#4a4f58", maxWidth: 1000 }}>{desc.length > 120 ? desc.slice(0, 117) + "..." : desc}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 26, color: "#4a4f58" }}>
          <div style={{ display: "flex", gap: 30 }}>
            {["Runs in your browser", "Nothing uploaded", "No sign-up"].map((x) => (
              <span key={x} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ display: "flex", width: 12, height: 12, borderRadius: 9999, background: "#1f5e96" }} />
                {x}
              </span>
            ))}
          </div>
          <div style={{ display: "flex", color: "#16181d", fontWeight: 700 }}>{DATA.name}</div>
        </div>
      </div>
    ),
    toolOgSize
  )
}
