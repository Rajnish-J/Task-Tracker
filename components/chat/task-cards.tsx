"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarClock } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CARDS_SHOWN, dueText, taskPath, type FoundTask } from "@/lib/ai/found-tasks";
import { priorityClasses } from "@/lib/priority-classes";
import { cn } from "@/lib/utils";

// Tasks a search found, each opening on its board.
export function TaskCards({ tasks, total }: { tasks: FoundTask[]; total: number }) {
  const [all, setAll] = React.useState(false);
  const shown = all ? tasks : tasks.slice(0, CARDS_SHOWN);

  return (
    <div className="space-y-1.5 px-1.5 py-1">
      <ul aria-label="Tasks found" className="space-y-1.5">
        {shown.map((task) => (
          <li key={task.id}>
            <Link
              href={taskPath(task)}
              className="block rounded-lg border bg-card px-3 py-2 transition-colors hover:bg-accent"
            >
              <span className="block text-sm font-medium">{task.title}</span>
              <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <Badge variant="outline">{task.status}</Badge>
                <Badge className={cn("border-0", priorityClasses[task.priority])}>
                  {task.priority.toLowerCase()}
                </Badge>
                {task.dueDate ? (
                  <span className="inline-flex items-center gap-1">
                    <CalendarClock aria-hidden className="size-3" />
                    Due {dueText(task.dueDate)}
                  </span>
                ) : null}
                <span className="min-w-0 truncate">{task.project}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {!all && tasks.length > CARDS_SHOWN ? (
        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setAll(true)}>
          Show {tasks.length - CARDS_SHOWN} more
        </Button>
      ) : null}
      {total > tasks.length && (all || tasks.length <= CARDS_SHOWN) ? (
        <p className="text-xs text-muted-foreground">
          And {total - tasks.length} more. Narrow the search to see them.
        </p>
      ) : null}
    </div>
  );
}
