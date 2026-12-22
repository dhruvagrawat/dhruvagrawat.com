/* ── Services shown on /status ────────────────────────────────────────────────
   This list is the single source of truth. When Supabase is connected, the
   `status_services` table is synced to it (rows not listed here are switched
   off) and every check is stored there, which gives the history bars and
   uptime %. Without Supabase, /status checks these sites live instead.

   Only my own products and sites belong here: client sites are not monitored
   publicly.
   ──────────────────────────────────────────────────────────────────────────── */
export type FallbackService = { name: string; url: string; group: string; description?: string; type?: "website" | "api" | "server" }

export const fallbackServices: FallbackService[] = [
  // Personal
  { name: "dhruvagrawat.com", url: "https://www.dhruvagrawat.com", group: "Personal", description: "This website" },

  // Products
  { name: "Rolewire", url: "https://jobsearch.dhruvagrawat.com", group: "Products", description: "Job search from company career pages" },
  { name: "Argos", url: "https://argos.dhruvagrawat.com", group: "Products", description: "3D-printing store with instant quotes" },
  { name: "Cart Pool", url: "https://cartpool-one.vercel.app", group: "Products", description: "Group carts for Shopify" },
  { name: "Applyo", url: "https://applyo.dhruvagrawat.com", group: "Products", description: "AI job-application assistant" },
  { name: "Ferry", url: "https://ferry.dhruvagrawat.com", group: "Products", description: "Offline encrypted mesh messenger" },
  { name: "Voltbot", url: "https://dino.dhruvagrawat.com", group: "Products", description: "Neon-arcade runner game site" },

  // Science & creative
  { name: "TALOS", url: "https://talos.dhruvagrawat.com", group: "Science & creative", description: "Self-driving simulator" },
  { name: "Nakime Volt", url: "https://nakime.dhruvagrawat.com", group: "Science & creative", description: "Security operations dashboard demo" },
  { name: "Kairos", url: "https://kairos.dhruvagrawat.com", group: "Science & creative", description: "Order-book terminal" },
  { name: "Flybrain", url: "https://fly-brain-sim.vercel.app", group: "Science & creative", description: "Fruit-fly brain simulation" },
  { name: "Sonolith", url: "https://sonos.dhruvagrawat.com", group: "Science & creative", description: "Audio visualizer" },

  // Tools
  { name: "Convert", url: "https://convert.dhruvagrawat.com", group: "Tools", description: "File converter" },
  { name: "HookX", url: "https://virus-checker.dhruvagrawat.com", group: "Tools", description: "URL security scanner" },
  { name: "Cook", url: "https://cook.dhruvagrawat.com", group: "Tools", description: "Recipes" },
  { name: "Love", url: "https://love.dhruvagrawat.com", group: "Tools" },

  // Studio
  { name: "quadcydle.com", url: "https://www.quadcydle.com", group: "Quadcydle", description: "My studio's site" },
]
