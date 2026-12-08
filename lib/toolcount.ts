import { KIT } from "./kit/catalog"
import { TOOLS } from "./tools"

/** Every distinct tool a visitor can open: the browser toolkit plus the standalone tool pages. */
const kitPages = KIT.filter((t) => !t.href).length
const standalone = TOOLS.filter((t) => t.category !== "Services").length
export const TOOL_COUNT = kitPages + standalone
/** Rounded down to the nearest 10, for copy like "540+ tools". */
export const TOOL_COUNT_ROUND = `${Math.floor(TOOL_COUNT / 10) * 10}+`
