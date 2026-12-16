import Form from "next/form";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search, SearchX } from "lucide-react";

import { FoodDetailDialog } from "@/components/health/food-detail-dialog";
import { AddCustomFoodButton } from "@/components/health/add-custom-food-button";
import { HealthHeader } from "@/components/health/health-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  FOOD_CATEGORY_LABELS,
  FOOD_CATEGORY_VALUES,
  FOOD_DIET_LABELS,
  FOOD_DIET_VALUES,
  type FoodCategory,
  type FoodDiet,
} from "@/lib/health/constants";
import {
  getFoodCatalogPage,
  getFoodDetail,
  getHealthProfile,
  type FoodCatalogScope,
} from "@/lib/health/data";
import { formatNutrientValue, servingHint } from "@/lib/health/food-format";
import type { FoodSearchResult } from "@/lib/health/food-ranking";
import { microReferencesForProfile } from "@/lib/health/nutrition";
import { getHealthToday } from "@/lib/health/today";
import { cn } from "@/lib/utils";

// Settings → Food catalog → All foods: every food the user can log (the shared
// catalog plus their custom foods), searchable and filterable by owner,
// diet and category. Clicking a food opens its nutrient breakdown
// (?food=<id>), where it can also be edited.

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PATH = "/health/settings/foods/all";
const PAGE_SIZE = 50;
const SCOPES: { value: FoodCatalogScope; label: string }[] = [
  { value: "all", label: "All" },
  { value: "catalog", label: "Catalog" },
  { value: "custom", label: "My foods" },
];

type Filters = { q: string; category: FoodCategory | null; diet: FoodDiet | null; scope: FoodCatalogScope; page: number };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseFilters(params: Record<string, string | string[] | undefined>): Filters {
  const category = first(params.category);
  const diet = first(params.diet);
  const scope = first(params.scope);
  const page = Number.parseInt(first(params.page) ?? "1", 10);
  return {
    q: (first(params.q) ?? "").slice(0, 80),
    category: FOOD_CATEGORY_VALUES.includes(category as FoodCategory) ? (category as FoodCategory) : null,
    diet: FOOD_DIET_VALUES.includes(diet as FoodDiet) ? (diet as FoodDiet) : null,
    scope: SCOPES.some((s) => s.value === scope) ? (scope as FoodCatalogScope) : "all",
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

// A link to this page with some filters changed. Changing a filter resets the
// page; the food param is only set when asked for.
function hrefFor(filters: Filters, patch: Partial<Filters> & { food?: string }): string {
  const next = { ...filters, page: 1, ...patch };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.category) params.set("category", next.category);
  if (next.diet) params.set("diet", next.diet);
  if (next.scope !== "all") params.set("scope", next.scope);
  if (next.page > 1) params.set("page", String(next.page));
  if (patch.food) params.set("food", patch.food);
  const query = params.toString();
  return query ? `${PATH}?${query}` : PATH;
}

export async function FoodBrowserPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const filters = parseFilters(params);
  const foodId = first(params.food);
  const today = await getHealthToday();
  const [catalog, food, profile] = await Promise.all([
    getFoodCatalogPage({
      query: filters.q || null,
      category: filters.category,
      diet: filters.diet,
      scope: filters.scope,
      page: filters.page,
      pageSize: PAGE_SIZE,
    }),
    foodId ? getFoodDetail(foodId) : Promise.resolve(null),
    getHealthProfile(),
  ]);
  // Keep the page actually shown (a too-high ?page= is clamped).
  const shown = { ...filters, page: catalog.page };
  const firstRow = catalog.total === 0 ? 0 : (catalog.page - 1) * catalog.pageSize + 1;
  const lastRow = Math.min(catalog.total, catalog.page * catalog.pageSize);
  const filtered = Boolean(filters.q || filters.category || filters.diet || filters.scope !== "all");

  return (
    <>
      <HealthHeader
        title="All foods"
        description="Every food you can log. Pick one to see its nutrients, or to correct them."
        breadcrumb={{ label: "All foods", parent: { label: "Food catalog", href: "/health/settings/foods" } }}
        showRange={false}
        actions={<AddCustomFoodButton />}
      />
      <div className="space-y-4">
        <Form action={PATH} className="flex gap-2" role="search">
          {filters.category ? <input type="hidden" name="category" value={filters.category} /> : null}
          {filters.diet ? <input type="hidden" name="diet" value={filters.diet} /> : null}
          {filters.scope !== "all" ? <input type="hidden" name="scope" value={filters.scope} /> : null}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              name="q"
              defaultValue={filters.q}
              placeholder="Search by name, brand or alias"
              aria-label="Search foods"
              maxLength={80}
              className="pl-8"
            />
          </div>
          <Button type="submit" variant="outline">
            Search
          </Button>
        </Form>

        <div className="space-y-2">
          <FilterChips
            label="Show"
            items={SCOPES.map((scope) => ({
              key: scope.value,
              label: scope.label,
              href: hrefFor(filters, { scope: scope.value }),
              active: filters.scope === scope.value,
            }))}
          />
          <FilterChips
            label="Diet"
            items={[
              { key: "any", label: "Any", href: hrefFor(filters, { diet: null }), active: !filters.diet },
              ...FOOD_DIET_VALUES.map((diet) => ({
                key: diet,
                label: FOOD_DIET_LABELS[diet],
                href: hrefFor(filters, { diet }),
                active: filters.diet === diet,
              })),
            ]}
          />
          <FilterChips
            label="Category"
            items={[
              { key: "any", label: "Any", href: hrefFor(filters, { category: null }), active: !filters.category },
              ...FOOD_CATEGORY_VALUES.map((category) => ({
                key: category,
                label: FOOD_CATEGORY_LABELS[category],
                href: hrefFor(filters, { category }),
                active: filters.category === category,
              })),
            ]}
          />
        </div>

        <Card className="gap-0 bg-card/80 py-0 backdrop-blur">
          <CardContent className="p-0">
            <div className="flex items-center justify-between gap-3 border-b px-4 py-2.5 text-xs text-muted-foreground">
              <span aria-live="polite">
                {catalog.total === 0
                  ? "No foods"
                  : `${firstRow.toLocaleString("en-US")}–${lastRow.toLocaleString("en-US")} of ${catalog.total.toLocaleString("en-US")} foods`}
              </span>
              <span className="hidden sm:inline">Values per 100 g or 100 ml</span>
            </div>
            {catalog.rows.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-12 text-center text-sm text-muted-foreground">
                <SearchX className="size-6" />
                {filtered ? (
                  <>
                    <p>No foods match these filters.</p>
                    <Link href={PATH} className="font-medium text-foreground underline underline-offset-4">
                      Clear filters
                    </Link>
                  </>
                ) : (
                  <>
                    <p>The catalog is empty.</p>
                    <Link
                      href="/health/settings/foods"
                      className="font-medium text-foreground underline underline-offset-4"
                    >
                      Import foods
                    </Link>
                  </>
                )}
              </div>
            ) : (
              <ul className="divide-y">
                {catalog.rows.map((row) => (
                  <FoodRow key={row.id} food={row} href={hrefFor(shown, { page: shown.page, food: row.id })} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {catalog.pageCount > 1 ? (
          <nav aria-label="Pages" className="flex items-center justify-between gap-3">
            <PageLink href={hrefFor(shown, { page: catalog.page - 1 })} disabled={catalog.page <= 1}>
              <ChevronLeft />
              Previous
            </PageLink>
            <span className="text-xs text-muted-foreground tabular-nums">
              Page {catalog.page} of {catalog.pageCount}
            </span>
            <PageLink href={hrefFor(shown, { page: catalog.page + 1 })} disabled={catalog.page >= catalog.pageCount}>
              Next
              <ChevronRight />
            </PageLink>
          </nav>
        ) : null}
      </div>
      <FoodDetailDialog food={food} references={microReferencesForProfile(profile, today)} />
    </>
  );
}

function FilterChips({
  label,
  items,
}: {
  label: string;
  items: { key: string; label: string; href: string; active: boolean }[];
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <span className="mr-1 text-xs text-muted-foreground">{label}</span>
      {items.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          scroll={false}
          aria-current={item.active ? "true" : undefined}
          className={cn(
            "rounded-full border px-2.5 py-1 text-xs transition-colors hover:bg-muted",
            item.active && "border-emerald-500/60 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300",
          )}
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}

function FoodRow({ food, href }: { food: FoodSearchResult; href: string }) {
  const serving = servingHint(food);
  return (
    <li>
      <Link
        href={href}
        scroll={false}
        className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
      >
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 truncate text-sm font-medium">
            {food.diet ? (
              <span
                className={cn("size-2 shrink-0 rounded-full", food.diet === "veg" ? "bg-emerald-500" : "bg-rose-500")}
                role="img"
                aria-label={FOOD_DIET_LABELS[food.diet]}
                title={FOOD_DIET_LABELS[food.diet]}
              />
            ) : null}
            <span className="truncate">{food.name}</span>
            {food.isCustom ? (
              <Badge variant="secondary" className="shrink-0">
                Custom
              </Badge>
            ) : null}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {[food.brand, FOOD_CATEGORY_LABELS[food.category], serving].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm font-medium tabular-nums">
            {formatNutrientValue("calories", food.calories)} kcal
            <span className="ml-1 text-xs font-normal text-muted-foreground">/ 100 {food.baseUnit}</span>
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            P {formatNutrientValue("proteinG", food.proteinG)} · C {formatNutrientValue("carbsG", food.carbsG)} · F{" "}
            {formatNutrientValue("fatG", food.fatG)}
          </p>
        </div>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}

function PageLink({ href, disabled, children }: { href: string; disabled: boolean; children: React.ReactNode }) {
  if (disabled) {
    return (
      <Button variant="outline" size="sm" disabled>
        {children}
      </Button>
    );
  }
  return (
    <Button variant="outline" size="sm" nativeButton={false} render={<Link href={href} />}>
      {children}
    </Button>
  );
}
