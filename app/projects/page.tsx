import { allProjects, projectGroups } from "@/content/projects"
import { ProjectsExplorer } from "@/components/project/projects-explorer"
import { Markdown } from "@/components/writing/markdown"

export const metadata = {
  title: "Projects — Products, Simulations, Tools & Open Source",
  description:
    "Everything Dhruv Agrawat has built: Rolewire, Argos, Applyo, Flybrain (a whole fruit-fly brain in the browser), Sonolith, Nakime Volt, Voltbot and more, with live demos and source code.",
  alternates: { canonical: "/projects" },
}

export default function ProjectsPage() {
  const stats = [
    { value: allProjects.length, label: "projects" },
    { value: allProjects.filter((p) => p.liveUrl).length, label: "live to try" },
    { value: allProjects.filter((p) => p.githubUrl && !p.repoPrivate).length, label: "open source" },
    { value: allProjects.filter((p) => p.status?.toLowerCase() === "active").length, label: "active now" },
  ]

  return (
    <div className="mx-auto max-w-6xl px-1 pt-4 sm:px-4">
      <header className="mb-12">
        <p className="mb-4 font-mono text-[11px] uppercase tracking-[0.28em] text-muted-foreground">Projects</p>
        <h1 className="text-5xl leading-[0.95] sm:text-7xl">
          Things I&apos;ve <span className="italic">built.</span>
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-muted-foreground">
          Products I run, science and creative experiments, tools and open-source work: what each one does, what it&apos;s
          built with, and where to try it. Tap any card for the full overview. Private repos are marked with a lock; ask me if you&apos;d like a look.
        </p>

        <dl className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-3xl border bg-border sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="bg-background px-6 py-5">
              <dt className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{s.label}</dt>
              <dd className="mt-1 font-display text-4xl leading-none sm:text-5xl">{s.value}</dd>
            </div>
          ))}
        </dl>
      </header>

      <ProjectsExplorer
        groups={projectGroups.map((g) => ({ id: g.id, label: g.label, blurb: g.blurb, projects: g.projects }))}
        details={Object.fromEntries(
          allProjects
            .filter((p) => p.details)
            .map((p) => [
              p.slug,
              <Markdown
                key={p.slug}
                source={p.details!}
                className="prose max-w-none text-foreground dark:prose-invert prose-p:text-foreground/85 prose-li:text-foreground/85 prose-headings:font-display prose-headings:font-normal prose-a:text-[var(--accent-project)]"
              />,
            ])
        )}
      />
    </div>
  )
}
