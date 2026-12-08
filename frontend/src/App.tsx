import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Box,
  Checkbox,
  Divider,
  FormControlLabel,
  Snackbar,
  Stack,
  Typography,
} from "@mui/material";
import { useColorScheme } from "@mui/material/styles";
import { ColourSchemeButton, Logo, Navbar, User } from "@diamondlightsource/sci-react-ui";
import { api, ApiError } from "./api/client";
import type { PlotRequest, PlotSummary } from "./api/types";
import { useLivePlots } from "./hooks/useLivePlots";
import { useSelection } from "./hooks/useSelection";
import { useFacets } from "./hooks/useFacets";
import { usePlotSort } from "./hooks/usePlotSort";
import { ALL_SESSIONS, useInstrumentSessionFilter } from "./hooks/useInstrumentSessionFilter";
import { useAppInfo } from "./hooks/useAppInfo";
import { useUser } from "./hooks/useUser";
import { usePersistentState } from "./hooks/usePersistentState";
import { useResizableWidth } from "./hooks/useResizableWidth";
import { fmtTime } from "./format";
import { ConnectionStatus, PlotCapacity } from "./components/StatusChips";
import { ListToolbar } from "./components/ListToolbar";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { SessionSelect } from "./components/SessionSelect";
import { Facets } from "./components/Facets";
import { PlotList } from "./components/PlotList";
import { ChartPanel } from "./components/ChartPanel";
import { UploadDialog } from "./components/UploadDialog";
import type { ChartOptions, LayoutMode } from "./chartBuilder";

const DEFAULT_OPTIONS: ChartOptions = {
  errors: true,
  calc: true,
  diff: false,
  background: false,
  markers: false,
  logy: false,
  normalise: false,
};

export default function App() {
  const { plots, limits, connection, error: liveError, updatedAt, refresh } = useLivePlots();
  const liveIds = useMemo(() => plots.map((p) => p.id), [plots]);
  const newestId = useMemo(
    () =>
      plots.reduce<PlotSummary | null>(
        (best, p) => (best === null || p.created_at > best.created_at ? p : best),
        null,
      )?.id ?? null,
    [plots],
  );
  const { selected, toggle, selectMany, deselectMany } = useSelection(
    liveIds,
    newestId,
  );
  const sessionFilter = useInstrumentSessionFilter(plots);
  const facets = useFacets(sessionFilter.filtered);
  const { beamline, logoutUrl } = useAppInfo();
  const { user } = useUser();
  const { colorScheme } = useColorScheme();

  const [filterText, setFilterText] = useState("");
  const [mode, setMode] = usePersistentState<LayoutMode>("mode", "overlay");
  const [options, setOptions] = usePersistentState<ChartOptions>("opts", DEFAULT_OPTIONS);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDeleteSelected, setConfirmDeleteSelected] = useState(false);
  const [autoPlotLatest, setAutoPlotLatest] = usePersistentState<boolean>("autoPlotLatest", false);

  // With auto-plot on, tick each newly received plot as it arrives (and the
  // current newest when it is switched on). The first id seen on load is
  // left to useSelection, so a reload doesn't re-tick something cleared.
  const lastNewest = useRef<string | null>(null);
  useEffect(() => {
    const previous = lastNewest.current;
    lastNewest.current = newestId;
    if (autoPlotLatest && newestId !== null && previous !== null && newestId !== previous) {
      selectMany([newestId]);
    }
  }, [newestId, autoPlotLatest, selectMany]);
  const handleAutoPlotChange = (on: boolean) => {
    setAutoPlotLatest(on);
    if (on && newestId !== null) selectMany([newestId]);
  };
  const [toast, setToast] = useState<{ message: string; severity: "success" | "error" } | null>(null);

  const sidebar = useResizableWidth(440, 340, 720);

  const needle = filterText.trim().toLowerCase();
  const visiblePlots = useMemo(() => {
    if (!needle) return facets.visible;
    return facets.visible.filter((plot) =>
      [plot.name, plot.filepath ?? "", String(plot.filenumber ?? "")]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [facets.visible, needle]);

  const sort = usePlotSort(visiblePlots);

  const filtersActive =
    facets.isActive || needle !== "" || sessionFilter.session !== ALL_SESSIONS;
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const selectedSummaries = useMemo(
    () => plots.filter((p) => selectedSet.has(p.id)),
    [plots, selectedSet],
  );

  const emptyMessage = plots.length
    ? "No plots match the current filters."
    : connection === "connecting"
      ? "Loading plots…"
      : liveError
        ? "Plots could not be loaded."
        : "No plots yet — POST a DataPlot to /plot.";

  const notify = (message: string, severity: "success" | "error" = "error") =>
    setToast({ message, severity });

  const resetFilters = () => {
    setFilterText("");
    facets.reset();
    sessionFilter.setSession(ALL_SESSIONS);
  };

  const withErrorToast = async (action: () => Promise<unknown>, verb: string) => {
    try {
      await action();
      await refresh();
    } catch (err) {
      notify(`${verb} failed: ${err instanceof ApiError ? err.message : String(err)}`);
    }
  };

  const handleDelete = (id: string) => void withErrorToast(() => api.remove(id), "Delete");
  const handleTogglePin = (id: string, pinned: boolean) =>
    void withErrorToast(() => api.edit(id, { pinned }), "Pin");
  const handleCycleColour = (id: string, colourIndex: number) =>
    void withErrorToast(() => api.edit(id, { colour_index: colourIndex % 8 }), "Colour change");
  const handleRename = (id: string, name: string) =>
    void withErrorToast(() => api.edit(id, { name }), "Rename");

  const handleDeleteSelected = () => {
    setConfirmDeleteSelected(false);
    const ids = selectedSummaries.map((p) => p.id);
    void withErrorToast(async () => {
      const results = await Promise.allSettled(ids.map((id) => api.remove(id)));
      const failed = results.filter((r) => r.status === "rejected").length;
      if (failed) throw new ApiError(`${failed} of ${ids.length} could not be removed`);
    }, "Remove selected");
  };

  const handleClearServer = () => {
    setConfirmClear(false);
    void withErrorToast(() => api.clearAll(), "Delete all");
  };

  const handleUpload = async (data: PlotRequest) => {
    const response = await api.post(data);
    await refresh();
    notify(`Plotted "${data.title}" (${data.x.length} points).`, "success");
    if (response.id) selectMany([response.id]);
  };

  return (
    <Box sx={{ height: "100vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <Navbar
        surface="surface"
        variant="base"
        elevation={0}
        containerWidth={false}
        sx={{ px: 2 }}
        leftSlot={
          <Stack direction="row" spacing={2} alignItems="center" sx={{ minWidth: 0 }}>
            {/* Logo follows `mode`, which is "system" until the user picks one, so it
                stays on the light artwork under an OS dark scheme; fixedTone pins it
                to the resolved scheme. */}
            <Logo fixedTone={colorScheme === "dark" ? "dark" : "light"} />
            <Divider orientation="vertical" flexItem sx={{ my: 1, borderColor: "divider" }} />
            <Typography variant="h6" sx={{ fontWeight: 700, flexShrink: 0, lineHeight: 1 }}>
              xrpddatavis
            </Typography>
            {beamline && (
              <>
                <Divider
                  orientation="vertical"
                  flexItem
                  sx={{ my: 1, borderColor: "divider", display: { xs: "none", md: "block" } }}
                />
                <Typography
                  variant="h6"
                  sx={{
                    fontWeight: 600,
                    lineHeight: 1,
                    color: "text.secondary",
                    fontFamily: "var(--ds-font-family-mono)",
                    display: { xs: "none", md: "block" },
                  }}
                >
                  {beamline.toUpperCase()}
                </Typography>
              </>
            )}
            {sessionFilter.options.length > 0 && (
              <Box sx={{ display: { xs: "none", md: "flex" }, alignItems: "center" }}>
                <SessionSelect
                  options={sessionFilter.options}
                  value={sessionFilter.session}
                  onChange={sessionFilter.setSession}
                />
              </Box>
            )}
          </Stack>
        }
        rightSlot={
          <Stack direction="row" spacing={1.5} alignItems="center">
            <ConnectionStatus connection={connection} />
            <ColourSchemeButton />
            {user && (
              <User
                user={{ fedid: user.fedid, name: user.name ?? undefined }}
                onLogout={logoutUrl ? () => window.location.assign(logoutUrl) : undefined}
              />
            )}
          </Stack>
        }
      />

      {liveError && (
        <Alert severity="error" sx={{ borderRadius: 0 }}>
          Could not reach the server: {liveError}
        </Alert>
      )}

      <Box
        ref={sidebar.containerRef}
        sx={{
          flex: 1,
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          minHeight: 0,
          overflow: { xs: "auto", md: "hidden" },
        }}
      >
        <Box
          sx={{
            position: "relative",
            width: { xs: "100%", md: sidebar.width },
            flex: { xs: "0 0 auto", md: `0 0 ${sidebar.width}px` },
            maxHeight: { xs: "45vh", md: "none" },
            display: "flex",
            flexDirection: "column",
            minHeight: 0,
            borderStyle: "solid",
            borderWidth: { xs: "0 0 1px 0", md: "0 1px 0 0" },
            borderColor: "border.subtle",
            backgroundColor: "background.paper",
          }}
        >
          <Stack spacing={1.5} sx={{ p: 1.5, borderBottom: 1, borderColor: "divider" }}>
            <ListToolbar
              filterText={filterText}
              onFilterTextChange={setFilterText}
              onUpload={() => setUploadOpen(true)}
              onClearServer={() => setConfirmClear(true)}
              canClearServer={plots.length > 0}
              selectedCount={selectedSummaries.length}
              onDeleteSelected={() => setConfirmDeleteSelected(true)}
            />
            <Facets
              typeOptions={facets.typeOptions}
              dataTypes={facets.dataTypes}
              onTypesChange={facets.setTypes}
              filenumberQuery={facets.filenumberQuery}
              filenumberQueryValid={facets.filenumberQueryValid}
              onFilenumberQueryChange={facets.setFilenumberQuery}
              statusOptions={facets.statusOptions}
              status={facets.status}
              onStatusChange={facets.setStatus}
            />
            <FormControlLabel
              sx={{ ml: -0.5 }}
              control={
                <Checkbox
                  size="small"
                  sx={{ p: 0.5 }}
                  checked={autoPlotLatest}
                  onChange={(e) => handleAutoPlotChange(e.target.checked)}
                />
              }
              label={<Typography variant="body2">Auto-plot latest</Typography>}
            />
          </Stack>

          <PlotList
            plots={sort.sorted}
            selected={selected}
            onToggle={toggle}
            onSelectAll={selectMany}
            onDeselectAll={deselectMany}
            onDelete={handleDelete}
            onTogglePin={handleTogglePin}
            onCycleColour={handleCycleColour}
            onRename={handleRename}
            totalCount={plots.length}
            filtersActive={filtersActive}
            onClearFilters={resetFilters}
            sortOrder={sort.order}
            onSortOrderChange={sort.setOrder}
            ttlSeconds={limits.ttl_seconds}
            emptyMessage={emptyMessage}
          />

          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            sx={{ px: 1.5, py: 1, borderTop: 1, borderColor: "divider" }}
          >
            <PlotCapacity held={plots.length} maxPlots={limits.max_plots} ttlSeconds={limits.ttl_seconds} />
            <Typography variant="meta" sx={{ color: "text.muted" }}>
              {updatedAt ? `updated ${fmtTime(updatedAt)}` : ""}
            </Typography>
          </Stack>

          {/* Resize handle - drag or focus + arrow keys; hidden on narrow layouts via CSS below */}
          <Box
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize the plot list"
            aria-valuemin={340}
            aria-valuemax={720}
            aria-valuenow={Math.round(sidebar.width)}
            tabIndex={0}
            onPointerDown={sidebar.onPointerDown}
            onPointerMove={sidebar.onPointerMove}
            onPointerUp={sidebar.onPointerUp}
            onKeyDown={sidebar.onKeyDown}
            sx={{
              display: { xs: "none", md: "block" },
              position: "absolute",
              top: 0,
              bottom: 0,
              right: -4,
              width: 8,
              cursor: "col-resize",
              touchAction: "none",
              zIndex: 3,
              "&:hover::after, &:focus-visible::after": { backgroundColor: "primary.main" },
              "&::after": {
                content: '""',
                position: "absolute",
                top: 0,
                bottom: 0,
                left: 3,
                width: 2,
                backgroundColor: sidebar.dragging ? "primary.main" : "transparent",
              },
            }}
          />
        </Box>

        <Box
          sx={{
            flex: { xs: "0 0 60vh", md: 1 },
            height: { xs: "60vh", md: "auto" },
            minHeight: 0,
            display: "flex",
          }}
        >
          <ChartPanel
            selectedSummaries={selectedSummaries}
            hasAnyPlots={plots.length > 0}
            mode={mode}
            onModeChange={setMode}
            options={options}
            onOptionsChange={setOptions}
          />
        </Box>
      </Box>

      <UploadDialog open={uploadOpen} onClose={() => setUploadOpen(false)} onSubmit={handleUpload} />

      <ConfirmDialog
        open={confirmClear}
        title={`Delete all ${plots.length} plots?`}
        confirmLabel="Delete all"
        destructive
        onConfirm={handleClearServer}
        onCancel={() => setConfirmClear(false)}
      >
        This removes every plot from the server for everyone, including pinned plots. It can't be undone.
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmDeleteSelected}
        title={`Remove ${selectedSummaries.length} selected plot${selectedSummaries.length === 1 ? "" : "s"}?`}
        confirmLabel="Remove"
        destructive
        onConfirm={handleDeleteSelected}
        onCancel={() => setConfirmDeleteSelected(false)}
      >
        This deletes the selected plots from the server for everyone
        {selectedSummaries.some((p) => p.pinned) ? ", including pinned ones" : ""}. It can't be undone.
      </ConfirmDialog>

      <Snackbar
        open={toast !== null}
        autoHideDuration={6000}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        {toast ? (
          <Alert severity={toast.severity} onClose={() => setToast(null)} variant="filled">
            {toast.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Box>
  );
}
