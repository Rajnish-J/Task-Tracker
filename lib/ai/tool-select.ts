// "Auto-select tools": narrow the tool list sent to the model down to the ones
// a message plausibly needs, using a lexical index rather than an extra LLM
// call. With 22 small schemas the token saving is modest; the point is that a
// shorter, more relevant tool list makes the model pick better on the first try.
//
// Selection only ever narrows what the user already enabled — it can never
// re-enable a tool switched off in the Tools dialog, and it can never return an
// empty list (some providers reject one).

import {
  ALL_TOOL_NAMES,
  READ_TOOL_NAMES,
  TOOL_CATALOG,
  categoryFor,
  toolMetaFor,
} from "@/lib/ai/tool-catalog";
import { CHAT_TOOLS } from "@/lib/ai/tools";

export type SelectedTool = { name: string; label: string; category: string };

export type ToolSelection = {
  // What to hand createToolRuntime.
  names: string[];
  // What to show in the trace row.
  selected: SelectedTool[];
  // The size of the pool chosen from, so the UI can say "7 of 22".
  total: number;
  reason: string;
};

// A direct hit on a tool's own name beats a hit on its long description, which
// would otherwise dominate purely by having more words in it.
const FIELD_WEIGHT = { name: 4, label: 3, category: 2, description: 1 };

// Deliberately not stopped: add, get, make, set, move, show, list — in this
// domain those verbs are the whole signal.
const STOP_WORDS = new Set([
  "the", "a", "an", "and", "or", "to", "for", "of", "in", "on", "at", "by",
  "my", "me", "i", "we", "it", "its", "is", "are", "was", "be", "been",
  "that", "this", "these", "those", "with", "from", "into", "as", "but",
  "please", "can", "could", "would", "should", "will", "then", "also", "just",
  "you", "your", "do", "does", "did", "have", "has", "had", "if", "so",
]);

// Enough stemming to collide projects/project, moving/move, created/create.
// A full Porter stemmer would be overkill for a 22-entry index.
function stem(word: string): string {
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith("ing") && word.length > 5) return word.slice(0, -3);
  if (word.endsWith("ed") && word.length > 4) return word.slice(0, -2);
  if (word.endsWith("es") && word.length > 4) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss") && word.length > 3) return word.slice(0, -1);
  return word;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word))
    .map(stem);
}

// The honest weakness of a lexical index is vocabulary: "rename the Q3 board"
// matches no label and no description in the catalog. These are the words
// people actually use for things this app calls something else.
const SYNONYMS: Record<string, string[]> = {
  rename: ["update_section", "update_project", "update_column", "update_task", "update_story_task"],
  remove: ["delete_task", "delete_story_task", "delete_project", "delete_section", "delete_column"],
  drop: ["delete_task", "delete_story_task", "delete_project"],
  archive: ["delete_task", "delete_project"],
  done: ["toggle_story_task", "move_task"],
  complete: ["toggle_story_task", "move_task"],
  finish: ["toggle_story_task", "move_task"],
  tick: ["toggle_story_task"],
  check: ["toggle_story_task"],
  board: ["get_project_board", "create_project", "update_project"],
  card: ["create_task", "update_task", "move_task", "get_project_board"],
  ticket: ["create_task", "update_task"],
  issue: ["create_task", "update_task"],
  story: ["create_story_tasks", "create_story_task"],
  subtask: ["create_story_task", "create_story_tasks"],
  step: ["create_story_tasks"],
  status: ["move_task", "create_column", "update_column"],
  column: ["move_task", "create_column", "update_column", "delete_column"],
  stage: ["move_task", "create_column"],
  due: ["update_task", "create_task"],
  deadline: ["update_task", "create_task"],
  overdue: ["get_project_board", "update_task"],
  priority: ["update_task", "create_task"],
  folder: ["create_section", "update_section", "list_sections"],
  group: ["create_section", "update_section"],
};

type IndexEntry = {
  name: string;
  label: string;
  category: string;
  isRead: boolean;
  // token -> summed field weight
  weights: Map<string, number>;
};

// Built once at module load. Tokens are counted once per field (Set semantics,
// not term frequency) so a verbose description cannot outweigh a label hit.
const INDEX: IndexEntry[] = (() => {
  const descriptions = new Map(CHAT_TOOLS.map((def) => [def.name, def.description]));

  const entries = TOOL_CATALOG.flatMap((group) =>
    group.tools.map((tool) => {
      const weights = new Map<string, number>();
      const add = (text: string, weight: number) => {
        for (const token of new Set(tokenize(text))) {
          weights.set(token, (weights.get(token) ?? 0) + weight);
        }
      };
      add(tool.name, FIELD_WEIGHT.name);
      add(tool.label, FIELD_WEIGHT.label);
      add(group.category, FIELD_WEIGHT.category);
      add(descriptions.get(tool.name) ?? tool.blurb, FIELD_WEIGHT.description);

      return {
        name: tool.name,
        label: tool.label,
        category: group.category,
        isRead: READ_TOOL_NAMES.includes(tool.name),
        weights,
      };
    }),
  );

  // Fold the synonyms in at label strength.
  for (const [word, toolNames] of Object.entries(SYNONYMS)) {
    const token = stem(word);
    for (const toolName of toolNames) {
      const entry = entries.find((candidate) => candidate.name === toolName);
      if (!entry) continue;
      entry.weights.set(token, (entry.weights.get(token) ?? 0) + FIELD_WEIGHT.label);
    }
  }

  return entries;
})();

// At least a label-strength hit counts as a match.
const MIN_SCORE = FIELD_WEIGHT.label;
// The four read tools plus headroom, so a near-miss still leaves room to work.
const MIN_SELECTED = 6;
const MAX_SELECTED = 12;
// Below this, narrowing costs more in prompt-cache misses than it saves.
const MIN_SAVING = 4;

function toSelected(entry: IndexEntry): SelectedTool {
  return { name: entry.name, label: entry.label, category: entry.category };
}

function selectAll(names: string[], reason: string): ToolSelection {
  const selected = names.map((name) => ({
    name,
    label: toolMetaFor(name)?.label ?? name,
    category: categoryFor(name) ?? "Other",
  }));
  return { names, selected, total: names.length, reason };
}

export function selectTools(message: string, enabled: string[]): ToolSelection {
  // Mirrors createToolRuntime's rule that an empty list means "no filter".
  const pool = enabled.length ? INDEX.filter((entry) => enabled.includes(entry.name)) : INDEX;
  const total = pool.length;
  if (total === 0) return selectAll(ALL_TOOL_NAMES, "No tools were enabled — using all of them.");

  const tokens = new Set(tokenize(message));
  const scoreOf = (entry: IndexEntry) => {
    let score = 0;
    for (const token of tokens) score += entry.weights.get(token) ?? 0;
    return score;
  };

  // The read tools are held out of the ranking entirely rather than given a
  // score floor. Scoring them meant a message matching many actions could push
  // them past the cap and drop them — and without list_projects/get_task the
  // model has no way to turn a name the user typed into a real id, which is
  // exactly when it starts inventing them.
  const reads = pool.filter((entry) => entry.isRead);
  const actions = pool
    .filter((entry) => !entry.isRead)
    .map((entry) => ({ entry, score: scoreOf(entry) }))
    .sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name));

  const budget = Math.max(0, MAX_SELECTED - reads.length);
  let kept = actions.filter((candidate) => candidate.score >= MIN_SCORE).slice(0, budget);
  // A vague message ("hello") matches nothing; leave some room to act anyway.
  if (reads.length + kept.length < MIN_SELECTED) {
    kept = actions.slice(0, Math.min(budget, MIN_SELECTED - reads.length));
  }

  const selected = [...kept.map((candidate) => toSelected(candidate.entry)), ...reads.map(toSelected)];

  // Below this, narrowing costs more in prompt-cache misses than it saves.
  if (total - selected.length < MIN_SAVING) {
    return selectAll(
      pool.map((entry) => entry.name),
      "Nothing narrowed the tool set — every enabled tool is available.",
    );
  }

  const matched = kept.filter((candidate) => candidate.score >= MIN_SCORE).length;
  return {
    names: selected.map((tool) => tool.name),
    selected,
    total,
    reason: matched
      ? `matched ${matched} ${matched === 1 ? "tool" : "tools"} to your message, plus the ${reads.length} read ${reads.length === 1 ? "tool" : "tools"}.`
      : `nothing matched your message, so the read tools were kept${kept.length ? " with a few common actions" : ""}.`,
  };
}
