import { toolMetadata } from "@/lib/tools"
import { ToolLayout } from "@/components/tools/tool-seo"

export const metadata = toolMetadata("secret-santa")

export default function Layout({ children }: { children: React.ReactNode }) {
  return <ToolLayout slug="secret-santa" width="max-w-4xl">{children}</ToolLayout>
}
