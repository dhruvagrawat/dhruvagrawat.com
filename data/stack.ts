/**
 * Everything on the "kit I carry" section of the home page.
 * `icon` is a key in data/brand-icons.ts, or one of the custom marks in
 * components/summit/stack.tsx (java, slack, aws, vscode, reactnative, yolo).
 * `match` lists lowercase fragments of project `technologies` entries, used to count
 * how many projects on the site use the tool.
 * A fragment starting with "=" must match the whole entry (a version number after it is allowed). Tools used mainly at work carry `work`.
 */
export type StackTool = { name: string; icon: string; match?: string[]; work?: boolean }
export type StackGroup = { id: string; title: string; blurb: string; wide?: boolean; tools: StackTool[] }

export const STACK: StackGroup[] = [
  {
    id: "frontend",
    title: "Frontend & motion",
    blurb: "Interfaces that feel quick, from dashboards to WebGL scenes.",
    wide: true,
    tools: [
      { name: "React", icon: "react", match: ["=react"] },
      { name: "Next.js", icon: "nextdotjs", match: ["next.js"] },
      { name: "Tailwind CSS", icon: "tailwindcss", match: ["tailwind"] },
      { name: "shadcn/ui", icon: "shadcnui", match: ["shadcn"] },
      { name: "Redux", icon: "redux", match: ["redux"] },
      { name: "Framer Motion", icon: "framer", match: ["framer motion", "motion"] },
      { name: "Three.js", icon: "threedotjs", match: ["three.js", "react three fiber"] },
      { name: "WebGL", icon: "webgl", match: ["webgl", "glsl"] },
      { name: "Vite", icon: "vite", match: ["=vite"] },
    ],
  },
  {
    id: "languages",
    title: "Languages",
    blurb: "TypeScript daily; the rest when the problem asks.",
    tools: [
      { name: "TypeScript", icon: "typescript", match: ["typescript"] },
      { name: "JavaScript", icon: "javascript", match: ["=javascript"] },
      { name: "Python", icon: "python", match: ["python", "numpy", "fastapi"] },
      { name: "Rust", icon: "rust", match: ["rust"] },
      { name: "Go", icon: "go" },
      { name: "Java", icon: "java" },
      { name: "C++", icon: "cplusplus" },
      { name: "Lua", icon: "lua", match: ["lua"] },
      { name: "HTML", icon: "html5", match: ["=html"] },
      { name: "CSS", icon: "css", match: ["=css"] },
    ],
  },
  {
    id: "backend",
    title: "Backend & APIs",
    blurb: "Servers, realtime, payments, auth and email.",
    tools: [
      { name: "Node.js", icon: "nodedotjs", match: ["node.js", "express"] },
      { name: "Express", icon: "express", match: ["express"] },
      { name: "FastAPI", icon: "fastapi", match: ["fastapi"] },
      { name: "Socket.io", icon: "socketdotio", match: ["socket.io", "websockets"] },
      { name: "WebRTC", icon: "webrtc", match: ["webrtc"] },
      { name: "LiveKit", icon: "livekit", match: ["livekit"] },
      { name: "Prisma", icon: "prisma", match: ["prisma"] },
      { name: "Drizzle", icon: "drizzle", match: ["drizzle"] },
      { name: "Clerk", icon: "clerk", match: ["clerk"] },
      { name: "Stripe", icon: "stripe", match: ["stripe"] },
      { name: "Razorpay", icon: "razorpay", match: ["razorpay"] },
      { name: "Resend", icon: "resend", match: ["resend", "react email"] },
    ],
  },
  {
    id: "data",
    title: "Data & storage",
    blurb: "Postgres by default, plus the pipelines I ran at CData.",
    tools: [
      { name: "PostgreSQL", icon: "postgresql", match: ["postgres"] },
      { name: "Supabase", icon: "supabase", match: ["supabase"] },
      { name: "MongoDB", icon: "mongodb", match: ["mongodb"] },
      { name: "MySQL", icon: "mysql", match: ["mysql"] },
      { name: "Firebase", icon: "firebase", match: ["firebase"] },
      { name: "Snowflake", icon: "snowflake", work: true },
      { name: "Apache Airflow", icon: "apacheairflow", work: true },
    ],
  },
  {
    id: "cloud",
    title: "Cloud & DevOps",
    blurb: "Shipping it, keeping it up, and the machine I do it from.",
    tools: [
      { name: "AWS", icon: "aws", work: true },
      { name: "Vercel", icon: "vercel", match: ["vercel"] },
      { name: "Cloudflare", icon: "cloudflare", match: ["cloudflare"] },
      { name: "Docker", icon: "docker", match: ["docker"] },
      { name: "Kubernetes", icon: "kubernetes" },
      { name: "GitHub Actions", icon: "githubactions" },
      { name: "Turborepo", icon: "turborepo", match: ["turborepo"] },
      { name: "pnpm", icon: "pnpm" },
      { name: "Linux", icon: "linux" },
      { name: "Arch Linux", icon: "archlinux", match: ["hyprland", "quickshell"] },
    ],
  },
  {
    id: "ai",
    title: "AI, vision & science",
    blurb: "Models in products, and simulations that run in a browser tab.",
    tools: [
      { name: "Claude", icon: "claude", match: ["claude"] },
      { name: "Gemini", icon: "googlegemini", match: ["gemini"] },
      { name: "OpenCV", icon: "opencv", match: ["opencv"] },
      { name: "MediaPipe", icon: "mediapipe", match: ["mediapipe"] },
      { name: "YOLO", icon: "yolo", match: ["yolo"] },
      { name: "NumPy", icon: "numpy", match: ["numpy", "numba"] },
      { name: "WebAssembly", icon: "webassembly", match: ["webassembly"] },
    ],
  },
  {
    id: "mobile",
    title: "Mobile & extensions",
    blurb: "Apps in your pocket and in your browser bar.",
    tools: [
      { name: "React Native", icon: "reactnative", match: ["react native"] },
      { name: "Expo", icon: "expo", match: ["expo", "=eas"] },
      { name: "Chrome extensions", icon: "googlechrome", match: ["chrome mv3"] },
    ],
  },
  {
    id: "team",
    title: "Collaboration & workflow",
    blurb: "How work moves on the teams I join: tickets, docs, design, review.",
    wide: true,
    tools: [
      { name: "Slack", icon: "slack" },
      { name: "Jira", icon: "jira" },
      { name: "Confluence", icon: "confluence" },
      { name: "Notion", icon: "notion" },
      { name: "Trello", icon: "trello" },
      { name: "Figma", icon: "figma" },
      { name: "GitHub", icon: "github" },
      { name: "Git", icon: "git", match: ["=git"] },
      { name: "Postman", icon: "postman" },
      { name: "VS Code", icon: "vscode" },
      { name: "Discord", icon: "discord" },
      { name: "Zoom", icon: "zoom" },
    ],
  },
]
