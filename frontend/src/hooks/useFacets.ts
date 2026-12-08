import { useEffect, useMemo } from "react";
import type { PlotSummary } from "../api/types";
import { usePersistentState } from "./usePersistentState";
import { parseFilenumberQuery } from "../filenumberQuery";

export const UNTYPED = "__untyped__";

export interface TypeOption {
  value: string;
  label: string;
  count: number;
}

export const ALL_STATUS = "all";

const STATUS_FILTERS = [
  { value: "pinned", label: "Pinned", test: (p: PlotSummary) => p.pinned },
  { value: "unpinned", label: "Unpinned", test: (p: PlotSummary) => !p.pinned },
  { value: "errors", label: "With errors", test: (p: PlotSummary) => p.has_errors },
  { value: "fit", label: "With fit", test: (p: PlotSummary) => p.has_fit },
] as const;

export interface StatusOption {
  value: string;
  label: string;
  count: number;
}

/**
 * Type and file-number filters for the sidebar. Type options are computed
 * from whatever plots are actually live - an option only exists while at
 * least one plot needs it - and are multi-select; an empty selection means
 * "all". File numbers are a free-text search accepting numbers and ranges
 * (see parseFilenumberQuery). The status filter (pinned, errors, fit) is
 * single-choice and narrows what the other two have already left.
 */
export function useFacets(plots: PlotSummary[]) {
  const [dataTypes, setDataTypes] = usePersistentState<string[]>("facetDataTypes", []);
  const [filenumberQuery, setFilenumberQuery] = usePersistentState<string>("facetFilenumberQuery", "");
  const [status, setStatus] = usePersistentState<string>("facetStatus", ALL_STATUS);

  const typeOptions = useMemo<TypeOption[]>(() => {
    const counts = new Map<string, number>();
    let untyped = 0;
    for (const plot of plots) {
      if (plot.data_type) counts.set(plot.data_type, (counts.get(plot.data_type) ?? 0) + 1);
      else untyped += 1;
    }
    const options: TypeOption[] = [...counts.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([type, count]) => ({ value: type, label: type.toUpperCase(), count }));
    if (untyped) options.push({ value: UNTYPED, label: "Untyped", count: untyped });
    return options;
  }, [plots]);

  const byType = useMemo(
    () =>
      dataTypes.length === 0
        ? plots
        : plots.filter((p) => dataTypes.includes(p.data_type || UNTYPED)),
    [plots, dataTypes],
  );

  // drop selected types that are no longer offered (e.g. that plot expired)
  useEffect(() => {
    const offered = new Set(typeOptions.map((o) => o.value));
    if (dataTypes.some((v) => !offered.has(v))) setDataTypes(dataTypes.filter((v) => offered.has(v)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typeOptions]);

  const parsedFilenumbers = useMemo(() => parseFilenumberQuery(filenumberQuery), [filenumberQuery]);

  const byFilenumber = useMemo(
    () =>
      parsedFilenumbers.match === null ? byType : byType.filter((p) => parsedFilenumbers.match!(p.filenumber)),
    [byType, parsedFilenumbers],
  );

  const statusOptions = useMemo<StatusOption[]>(() => {
    const options: StatusOption[] = [{ value: ALL_STATUS, label: "All", count: byFilenumber.length }];
    for (const { value, label, test } of STATUS_FILTERS) {
      const count = byFilenumber.filter(test).length;
      if (count) options.push({ value, label, count });
    }
    return options;
  }, [byFilenumber]);

  useEffect(() => {
    if (!statusOptions.some((o) => o.value === status)) setStatus(ALL_STATUS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusOptions]);

  const visible = useMemo(() => {
    const filter = STATUS_FILTERS.find((f) => f.value === status);
    return filter ? byFilenumber.filter(filter.test) : byFilenumber;
  }, [byFilenumber, status]);

  const reset = () => {
    setDataTypes([]);
    setFilenumberQuery("");
    setStatus(ALL_STATUS);
  };

  return {
    dataTypes,
    setTypes: setDataTypes,
    filenumberQuery,
    setFilenumberQuery,
    filenumberQueryValid: parsedFilenumbers.valid,
    status,
    setStatus,
    typeOptions,
    statusOptions,
    visible,
    reset,
    isActive: dataTypes.length > 0 || filenumberQuery.trim() !== "" || status !== ALL_STATUS,
  };
}
