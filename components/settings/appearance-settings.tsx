"use client";

import { Monitor, MoonStar, SunMedium } from "lucide-react";

import { DEFAULT_FONT, FONT_OPTIONS, useFont } from "@/components/font-provider";
import { useTheme } from "@/components/theme-provider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const themeOptions = [
  { value: "light" as const, label: "Light", icon: SunMedium },
  { value: "dark" as const, label: "Dark", icon: MoonStar },
  { value: "system" as const, label: "System", icon: Monitor },
];

// Theme and font. Saved to the account, so the same look shows in the Task,
// Health and Finance trackers and on every device.
export function AppearanceSettings() {
  const { theme, setTheme } = useTheme();
  const { font, setFont } = useFont();

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>Choose how the app looks. Saved to your account, so it follows you to every device.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="inline-flex rounded-lg border border-border/60 p-1">
            {themeOptions.map((option) => {
              const active = theme === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setTheme(option.value)}
                  className={cn(
                    "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                  aria-pressed={active}
                >
                  <option.icon className="size-4" />
                  {option.label}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Font</CardTitle>
          <CardDescription>
            Choose the typeface used across the app — saved to your account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="inline-flex rounded-lg border border-border/60 p-1">
            {FONT_OPTIONS.map((option) => {
              const active = font === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setFont(option.value)}
                  // Each label previews its own typeface.
                  style={{ fontFamily: `var(${option.cssVar}), sans-serif` }}
                  className={cn(
                    "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                  aria-pressed={active}
                >
                  {option.label}
                  {option.value === DEFAULT_FONT ? (
                    <span className="text-xs font-normal opacity-70">(default)</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
