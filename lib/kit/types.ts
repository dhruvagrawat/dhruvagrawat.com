import type { ComponentType, CSSProperties } from "react"

/* =========================================================================
   Toolkit: every tool is a small spec rendered by one shared runner.
   Everything runs in the visitor's browser. Nothing is uploaded.
   ========================================================================= */

export type Choice = string | [value: string, label: string]

export type Opt =
  | { key: string; label: string; type: "select"; choices: Choice[]; def: string; hint?: string }
  | { key: string; label: string; type: "number"; def: number; min?: number; max?: number; step?: number; suffix?: string; hint?: string }
  | { key: string; label: string; type: "range"; def: number; min: number; max: number; step?: number; suffix?: string; hint?: string }
  | { key: string; label: string; type: "text"; def: string; placeholder?: string; hint?: string }
  | { key: string; label: string; type: "textarea"; def: string; placeholder?: string; hint?: string }
  | { key: string; label: string; type: "bool"; def: boolean; hint?: string }
  | { key: string; label: string; type: "color"; def: string; hint?: string }
  | { key: string; label: string; type: "date"; def: string; hint?: string }
  | { key: string; label: string; type: "time"; def: string; hint?: string }

export type Vals = Record<string, any>

export type Stat = { label: string; value: string | number; hint?: string; big?: boolean }

export type Download = { blob: Blob; name: string }

/** What a file/image job can hand back to the page. */
export type Result = {
  stats?: Stat[]
  text?: string
  textLang?: string
  html?: string
  table?: { head: string[]; rows: (string | number)[][] }
  swatches?: string[]
  images?: { url: string; name: string; blob?: Blob }[]
  downloads?: Download[]
  note?: string
}

type Base = { opts?: Opt[]; note?: string }

/** Text in → text out (live). */
export type TextSpec = Base & {
  type: "text"
  run: (input: string, o: Vals) => string | Promise<string>
  sample?: string
  placeholder?: string
  /** monospace editor (default true) */
  mono?: boolean
  /** render output as HTML preview too */
  preview?: boolean
  outName?: string
  /** a tool with no input box (output comes from options only) */
  noInput?: boolean
}

/** Text in → numbers/insights out. */
export type StatsSpec = Base & {
  type: "stats"
  run: (input: string, o: Vals) => Result
  sample?: string
  placeholder?: string
  mono?: boolean
}

/** Form → results. */
export type CalcSpec = Base & {
  type: "calc"
  fields: Opt[]
  run: (v: Vals) => Result
}

/** Options → random/derived output, with Regenerate. */
export type GenSpec = Base & {
  type: "gen"
  run: (o: Vals) => string | Promise<string>
  mono?: boolean
  outName?: string
}

/** Image(s) → processed image(s). */
export type ImageSpec = Base & {
  type: "image"
  multi?: boolean
  /** draw the result for one image */
  run: (img: HTMLCanvasElement, o: Vals, file: File) => HTMLCanvasElement | Promise<HTMLCanvasElement>
  /** output type: defaults to the source type (png for non-web types) */
  format?: (o: Vals, file: File) => "image/png" | "image/jpeg" | "image/webp"
  quality?: (o: Vals) => number
  rename?: (name: string, o: Vals) => string
}

/** File(s) → anything. Covers PDF, ZIP, audio, inspectors and image info tools. */
export type FileSpec = Base & {
  type: "file"
  accept?: string
  multi?: boolean
  /** let the user reorder files (merge tools) */
  ordered?: boolean
  run: (files: File[], o: Vals, progress: (p: number, msg?: string) => void) => Promise<Result>
  /** run again automatically when options change */
  live?: boolean
  button?: string
}

/** Options → CSS with a live preview. */
export type CssSpec = Base & {
  type: "css"
  css: (o: Vals) => string
  style: (o: Vals) => CSSProperties
  /** preview content */
  content?: (o: Vals) => string
  stage?: (o: Vals) => CSSProperties
}

/** Options (+ optional image) → drawn image (social cards, thumbnails, patterns). */
export type CanvasSpec = Base & {
  type: "canvas"
  size: (o: Vals) => [number, number]
  draw: (ctx: CanvasRenderingContext2D, o: Vals, img?: HTMLImageElement) => void | Promise<void>
  image?: "optional" | "required"
  fileName?: string
}

export type CustomSpec = Base & { type: "custom"; C: ComponentType }

export type Spec = TextSpec | StatsSpec | CalcSpec | GenSpec | ImageSpec | FileSpec | CssSpec | CanvasSpec | CustomSpec

export type SpecMap = Record<string, Spec>
