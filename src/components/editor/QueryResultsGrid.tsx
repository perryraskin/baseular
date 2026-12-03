import { useMemo, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { QueryResult } from '../../types';

interface Props {
  results: QueryResult;
}

const ROW_HEIGHT = 32;
const HEADER_HEIGHT = 34;
const COLUMN_WIDTH = 180;
const MIN_GRID_HEIGHT = 180;

function formatCell(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function QueryResultsGrid({ results }: Props) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const columns = results.columns;
  const rows = results.rows;
  const rowCount = rows.length;

  const columnWidths = useMemo(() => columns.map(() => COLUMN_WIDTH), [columns]);

  const rowVirtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 16,
  });

  const columnVirtualizer = useVirtualizer({
    horizontal: true,
    count: columns.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => columnWidths[index] ?? COLUMN_WIDTH,
    overscan: 4,
  });

  const virtualRows = rowVirtualizer.getVirtualItems();
  const virtualColumns = columnVirtualizer.getVirtualItems();
  const totalWidth = columnVirtualizer.getTotalSize();
  const totalHeight = rowVirtualizer.getTotalSize() + HEADER_HEIGHT;

  return (
    <div className="border-t border-slate-800 flex-1 min-h-0 flex flex-col">
      <div className="px-3 py-2 border-b border-slate-800 bg-slate-950 flex items-center gap-3 text-xs">
        <span className="text-slate-400">
          {results.limited
            ? `Showing first ${rows.length.toLocaleString()} rows`
            : `${results.rowCount.toLocaleString()} rows`}
        </span>
        <span className="text-slate-600">•</span>
        <span className="text-slate-400">{columns.length.toLocaleString()} columns</span>
        <span className="text-slate-600">•</span>
        <span className="text-slate-400">{results.executionTime}ms</span>
      </div>

      <div
        ref={scrollRef}
        className="flex-1 min-h-[180px] overflow-auto bg-slate-950"
        style={{ minHeight: MIN_GRID_HEIGHT }}
      >
        <div
          className="relative"
          style={{
            width: totalWidth,
            height: totalHeight,
          }}
        >
          <div
            className="sticky top-0 z-20 bg-slate-900 border-b border-slate-800"
            style={{
              width: totalWidth,
              height: HEADER_HEIGHT,
            }}
          >
            {virtualColumns.map((virtualColumn) => {
              const column = columns[virtualColumn.index];
              return (
                <div
                  key={virtualColumn.key}
                  className="absolute top-0 h-full px-3 py-2 text-left text-slate-300 font-medium text-xs border-r border-slate-800 truncate"
                  style={{
                    left: virtualColumn.start,
                    width: virtualColumn.size,
                  }}
                  title={column}
                >
                  {column}
                </div>
              );
            })}
          </div>

          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index] ?? [];
            return (
              <div
                key={virtualRow.key}
                className="absolute left-0 border-b border-slate-800/60 hover:bg-slate-800/40"
                style={{
                  top: HEADER_HEIGHT + virtualRow.start,
                  width: totalWidth,
                  height: virtualRow.size,
                }}
              >
                {virtualColumns.map((virtualColumn) => {
                  const value = formatCell(row[virtualColumn.index]);
                  return (
                    <div
                      key={virtualColumn.key}
                      className="absolute top-0 h-full px-3 py-2 text-xs text-slate-300 border-r border-slate-800/60 whitespace-nowrap overflow-hidden text-ellipsis"
                      style={{
                        left: virtualColumn.start,
                        width: virtualColumn.size,
                      }}
                      title={value}
                    >
                      {value}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
