const si = require("simple-icons")
const by = Object.fromEntries(Object.values(si).map((i) => [i.slug, i]))
const slugs = "typescript javascript python cplusplus go rust lua html5 css react nextdotjs tailwindcss shadcnui redux framer threedotjs webgl vite nodedotjs express fastapi socketdotio prisma drizzle webrtc livekit stripe razorpay resend clerk postgresql mongodb mysql supabase firebase snowflake apacheairflow vercel cloudflare cloudflareworkers docker kubernetes githubactions linux archlinux turborepo pnpm claude googlegemini opencv mediapipe numpy webassembly expo googlechrome jira confluence notion figma trello github git postman discord zoom".split(" ")
const lum = (hex) => {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
let out = `// Brand marks from Simple Icons (CC0), trimmed to the ones the site uses.\n// Regenerate with the snippet in scripts/ if you add a tool.\nexport type BrandIcon = { title: string; hex: string; path: string; mono?: boolean }\n\nexport const BRAND_ICONS: Record<string, BrandIcon> = {\n`
for (const s of slugs) {
  const i = by[s]
  if (!i) throw new Error("missing " + s)
  const l = lum(i.hex), mono = l < 0.03 || l > 0.85
  out += `  ${JSON.stringify(s)}: { title: ${JSON.stringify(i.title)}, hex: "#${i.hex}", path: ${JSON.stringify(i.path)}${mono ? ", mono: true" : ""} },\n`
}
out += "}\n"
require("fs").writeFileSync(process.argv[2], out)
console.log(slugs.length, "icons", (out.length / 1024).toFixed(1) + "KB")
