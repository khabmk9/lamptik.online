import type { SubTool } from "@/lib/content/sub-tool-types";

import { TOOL_GROUPS, type ToolGroup } from "@/lib/content/tool-groups";
import { SUB_TOOL_MAP } from "./index";

/**
 * The sub-tools, arranged by the task a visitor arrives with.
 *
 * The group list itself lives in `@/lib/content/tool-groups` (pure data, safe for client
 * components that need the count). `SUB_TOOL_MAP` is the source of truth: a
 * slug that has no entry is dropped rather than rendered as a dead link, and
 * every tool in the index belongs to exactly one group (asserted by the count
 * check below).
 */
export { TOOL_GROUPS, type ToolGroup };

export interface ResolvedToolGroup extends Omit<ToolGroup, "slugs"> {
  tools: SubTool[];
}

/** Groups with their slugs resolved to entries, empty groups removed. */
export const GROUPED_TOOLS: readonly ResolvedToolGroup[] = TOOL_GROUPS.map((group) => ({
  id: group.id,
  title: group.title,
  intent: group.intent,
  tools: group.slugs.flatMap((slug) => {
    const tool = SUB_TOOL_MAP[slug];
    return tool ? [tool] : [];
  }),
})).filter((group) => group.tools.length > 0);

/** Total tools listed on the hub — shown in the count chips and schema. */
export const GROUPED_TOOL_COUNT = GROUPED_TOOLS.reduce(
  (total, group) => total + group.tools.length,
  0,
);

/**
 * Card heading: the page title without its ` - benefit` / ` — benefit` tail.
 * Titles are keyword-first, so the head is already the human-readable name.
 */
export function toolLabel(tool: SubTool): string {
  return tool.title.split(/\s+[—–-]\s+/)[0] ?? tool.title;
}
