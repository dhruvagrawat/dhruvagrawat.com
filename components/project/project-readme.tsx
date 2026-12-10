import { BookOpen } from "lucide-react"
import { Icons } from "@/components/icons"
import { projectReadme, projectReadmeSource } from "@/lib/readme"
import { Markdown } from "@/components/writing/markdown"
import type { ProjectMeta } from "@/content/types"
import { ReadmeAutoplay } from "./readme-autoplay"

/**
 * The long-form part of a project: its GitHub README in a GitHub-style panel when the repo has one,
 * otherwise the hand-written write-up. Rendered on the server.
 */
export function ProjectReadme({ p }: { p: ProjectMeta }) {
  const html = projectReadme(p.slug)
  if (html) {
    const repo = projectReadmeSource(p.slug)
    return (
      <section aria-label="README" className="overflow-hidden rounded-xl border">
        <header className="flex items-center justify-between gap-3 border-b bg-muted/40 px-4 py-2.5 text-sm">
          <span className="inline-flex items-center gap-2 font-medium">
            <BookOpen className="size-4 text-muted-foreground" /> README
          </span>
          {repo && p.githubUrl && (
            <a
              href={p.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-w-0 items-center gap-1.5 truncate font-mono text-xs text-muted-foreground hover:text-foreground"
            >
              <Icons.github className="size-3.5 shrink-0 fill-current" />
              <span className="truncate">{repo}</span>
            </a>
          )}
        </header>
        <div className="readme px-5 py-6 sm:px-10 sm:py-8" dangerouslySetInnerHTML={{ __html: html }} />
        <ReadmeAutoplay />
      </section>
    )
  }
  if (p.details)
    return (
      <Markdown
        source={p.details}
        className="prose max-w-none text-foreground dark:prose-invert prose-p:text-foreground/85 prose-li:text-foreground/85 prose-headings:font-display prose-headings:font-normal prose-a:text-[var(--accent-project)]"
      />
    )
  return null
}
