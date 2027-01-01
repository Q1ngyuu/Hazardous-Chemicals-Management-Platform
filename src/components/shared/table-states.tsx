import type { ReactNode } from "react";
import Link from "next/link";

import { Skeleton } from "@/components/ui/skeleton";
import {
  TableCell,
  TableRow,
} from "@/components/ui/table";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function TableEmpty({
  colSpan,
  children,
}: {
  colSpan: number;
  children: ReactNode;
}) {
  return (
    <TableRow>
      <TableCell
        colSpan={colSpan}
        className="h-28 text-center text-sm text-muted-foreground"
      >
        {children}
      </TableCell>
    </TableRow>
  );
}

export function TableSkeleton({
  columns,
  rows = 6,
}: {
  columns: number;
  rows?: number;
}) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <TableRow key={rowIndex}>
          {Array.from({ length: columns }).map((_, columnIndex) => (
            <TableCell key={columnIndex}>
              <Skeleton
                className={cn(
                  "h-4",
                  columnIndex === 0 ? "w-28" : "w-full min-w-10",
                )}
              />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

export function Pagination({
  page,
  totalPages,
  total,
  buildHref,
}: {
  page: number;
  totalPages: number;
  total: number;
  buildHref: (page: number) => string;
}) {
  const safePage = Math.min(Math.max(page, 1), Math.max(totalPages, 1));
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-sm text-muted-foreground">
        第 {safePage} / {Math.max(totalPages, 1)} 页，共 {total} 条
      </span>
      <div className="flex gap-2">
        {safePage > 1 ? (
          <Link
            href={buildHref(safePage - 1)}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            上一页
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "pointer-events-none opacity-50",
            )}
          >
            上一页
          </span>
        )}
        {safePage < totalPages ? (
          <Link
            href={buildHref(safePage + 1)}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            下一页
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "pointer-events-none opacity-50",
            )}
          >
            下一页
          </span>
        )}
      </div>
    </div>
  );
}
