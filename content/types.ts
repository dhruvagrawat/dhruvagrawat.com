export type BlogMeta = {
  slug: string
  title: string
  description: string
  date: string
  /** last meaningful update, ISO date */
  updated?: string
  tags: string[]
  readTime: number
  coverImage?: string
  /** short label shown above the title, e.g. "Arch Linux" */
  category?: string
  /** Markdown body — used for the table of contents and word count */
  body?: string
}

export type ArticleMeta = {
  slug: string
  title: string
  description: string
  date: string
  tags: string[]
  readTime: number
  coverImage?: string
  publication?: string
  updated?: string
  category?: string
  body?: string
}

export type RecipeMeta = {
  slug: string
  title: string
  description: string
  date: string
  category: string
  tags: string[]
  prepTime: number
  cookTime: number
  servings: number
  /** photo: /recipe-photos/<slug>.webp (made by scripts/recipe-photo.py), 4:3 works best */
  coverImage?: string
  /** required when the photo isn't yours (e.g. Creative Commons): shown under the photo */
  coverCredit?: { author: string; license: string; url: string }
  ingredients: string[]
  /** e.g. "Italian", "North Indian" — used for search results */
  cuisine?: string
  difficulty?: "Easy" | "Medium" | "Involved"
  vegetarian?: boolean
  /** short story/intro shown above the recipe (Markdown) */
  intro?: string
  /** ingredient groups; when present they replace the flat `ingredients` list on the page */
  ingredientGroups?: { title: string; items: string[] }[]
  /** method, grouped into stages */
  steps?: { title: string; items: string[] }[]
  tips?: string[]
  /** extra search keywords */
  keywords?: string[]
}

export type MusicMeta = {
  slug: string
  title: string
  artist?: string
  album?: string
  tags: string[]
  duration?: number
  coverImage?: string
  audioUrl?: string
  date: string
  /** tempo and key, shown on the release card */
  bpm?: number
  musicalKey?: string
  /** one line about the track */
  blurb?: string
}

/** Groups on /projects, shown in this order. */
export const PROJECT_CATEGORIES = [
  { id: "products", label: "Products", blurb: "Startups and apps I design, build and run." },
  { id: "research", label: "Science & creative", blurb: "Simulations, visualizers and experiments in the browser." },
  { id: "tools", label: "Tools", blurb: "Small utilities that run in the browser." },
  { id: "client", label: "Client work", blurb: "Websites and apps I've built for businesses." },
  { id: "open-source", label: "Open source & forks", blurb: "Forks I extend and fixes merged upstream." },
  { id: "websites", label: "Websites", blurb: "My studio's site and this one." },
  { id: "early", label: "Early work", blurb: "Hackathons and learning projects, 2023–2024." },
  { id: "portfolios", label: "Portfolios", blurb: "Personal sites for researchers, marketers and founders." },
] as const

export type ProjectCategory = (typeof PROJECT_CATEGORIES)[number]["id"]

export type ProjectMeta = {
  /** URL: /projects/<slug> */
  slug: string
  title: string
  /** one or two sentences, shown on cards and in search results */
  description: string
  technologies: string[]
  /** which group it sits in on /projects */
  category: ProjectCategory

  /** the GitHub repo is private: the button still shows, marked with a lock */
  repoPrivate?: boolean
  /** this repo is a fork: credit the original */
  forkOf?: { name: string; href: string }

  /** show on the home page (in list order) */
  featured?: boolean
  /** e.g. "2024" or "2023 – now"; falls back to the year of startDate */
  year?: string
  startDate?: string
  /** "Active", "Completed", "Archived"… Active gets a green dot */
  status?: string
  /** your part, e.g. "Co-founder & lead engineer" */
  role?: string
  /** who it was for, e.g. "Freelance · Acme Corp" */
  client?: string
  teamSize?: number

  liveUrl?: string
  githubUrl?: string
  /** any other buttons: case study, App Store, demo video… */
  links?: { label: string; href: string }[]

  /** screenshot, e.g. /projects/<slug>/cover.webp (16:9 works best); also the video's poster */
  coverImage?: string
  /** short muted looping demo, e.g. /projects/<slug>/demo.mp4 (16:9): plays on the card and in the popup */
  video?: string
  /** extra screenshots or clips (.mp4/.webm play as silent loops), shown in the popup and on the project page */
  galleryUrls?: string[]
  /** CSS colour for this project's accent, e.g. "#7c3aed" or "oklch(0.6 0.2 300)" */
  accent?: string

  /** short bullet results: "Cut deploy time from 20 min to 2" */
  highlights?: string[]
  /** long write-up for the project page (Markdown: ## headings, lists, images, links) */
  details?: string
}
