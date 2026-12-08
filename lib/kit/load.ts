import type { SpecMap } from "./types"

/** Each module is its own chunk, so a tool page only loads the code it needs. */
export const MODULES: Record<string, () => Promise<{ default: SpecMap }>> = {
  text: () => import("./impl/text"),
  dev: () => import("./impl/dev"),
  data: () => import("./impl/data"),
  calc: () => import("./impl/calc"),
  biz: () => import("./impl/biz"),
  security: () => import("./impl/security"),
  social: () => import("./impl/social"),
  design: () => import("./impl/design"),
  image: () => import("./impl/image"),
  pdf: () => import("./impl/pdf"),
  files: () => import("./impl/files"),
  media: () => import("./impl/media"),
}
