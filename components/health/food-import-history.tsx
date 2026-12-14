import { History } from "lucide-react";

import { HealthSection } from "@/components/health/health-section";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

// The user's recent import runs (FoodImportBatch rows), newest first.

export type FoodImportHistoryRow = {
  id: string;
  // Already formatted in the user's timezone.
  when: string;
  fileName: string;
  format: string;
  totalRows: number;
  insertedRows: number;
  updatedRows: number;
  skippedRows: number;
  errorRows: number;
  status: string;
};

export function FoodImportHistory({ rows }: { rows: FoodImportHistoryRow[] }) {
  return (
    <HealthSection icon={History} title="Import history" description="Your last 10 imports.">
      {rows.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">No imports yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <Table className="min-w-[640px] text-sm">
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>File</TableHead>
                <TableHead className="text-right">Rows</TableHead>
                <TableHead className="text-right">Added</TableHead>
                <TableHead className="text-right">Updated</TableHead>
                <TableHead className="text-right">Skipped</TableHead>
                <TableHead className="text-right">Errors</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{row.when}</TableCell>
                  <TableCell className="max-w-56 truncate font-medium">
                    {row.fileName}
                    <span className="ml-1.5 text-xs font-normal text-muted-foreground uppercase">{row.format}</span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{row.totalRows.toLocaleString("en-US")}</TableCell>
                  <TableCell className="text-right tabular-nums">{row.insertedRows.toLocaleString("en-US")}</TableCell>
                  <TableCell className="text-right tabular-nums">{row.updatedRows.toLocaleString("en-US")}</TableCell>
                  <TableCell className="text-right tabular-nums">{row.skippedRows.toLocaleString("en-US")}</TableCell>
                  <TableCell className="text-right tabular-nums">{row.errorRows.toLocaleString("en-US")}</TableCell>
                  <TableCell>
                    {row.status === "completed" ? (
                      <Badge variant="secondary">Completed</Badge>
                    ) : (
                      <Badge variant="destructive">Failed</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </HealthSection>
  );
}
