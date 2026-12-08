import { useState } from "react";
import {
  Button,
  Checkbox,
  Divider,
  IconButton,
  InputAdornment,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
} from "@mui/material";
import { ListX, MoreVertical, Search, Trash2, Upload, X } from "lucide-react";
import { ICON_SM, ICON_XS } from "../iconSizes";

interface ListToolbarProps {
  filterText: string;
  onFilterTextChange: (value: string) => void;
  onUpload: () => void;
  onClearServer: () => void;
  canClearServer: boolean;
  selectedCount: number;
  onDeleteSelected: () => void;
  autoPlotLatest: boolean;
  onAutoPlotLatestChange: (on: boolean) => void;
}

/** Search plus the list-level actions. Upload is the one routine action and
 * stays visible; the destructive "delete everything" lives behind the menu
 * so it never sits beside a safe action. */
export function ListToolbar({
  filterText,
  onFilterTextChange,
  onUpload,
  onClearServer,
  canClearServer,
  selectedCount,
  onDeleteSelected,
  autoPlotLatest,
  onAutoPlotLatestChange,
}: ListToolbarProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = () => setAnchor(null);

  return (
    <Stack direction="row" spacing={1} alignItems="center">
      <TextField
        size="small"
        type="search"
        placeholder="Name, file or scan #"
        value={filterText}
        onChange={(e) => onFilterTextChange(e.target.value)}
        fullWidth
        slotProps={{
          htmlInput: { "aria-label": "Filter plots by name, file or scan number" },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <Search {...ICON_XS} aria-hidden />
              </InputAdornment>
            ),
            endAdornment: filterText ? (
              <InputAdornment position="end">
                <IconButton
                  size="small"
                  edge="end"
                  aria-label="Clear search"
                  onClick={() => onFilterTextChange("")}
                >
                  <X {...ICON_XS} />
                </IconButton>
              </InputAdornment>
            ) : undefined,
          },
        }}
      />
      <Button
        variant="outlined"
        color="inherit"
        startIcon={<Upload {...ICON_SM} />}
        onClick={onUpload}
        sx={{ flexShrink: 0 }}
      >
        Upload
      </Button>
      <Tooltip title="More list actions">
        <IconButton
          size="small"
          aria-label="More list actions"
          aria-haspopup="menu"
          aria-expanded={anchor ? true : undefined}
          onClick={(e) => setAnchor(e.currentTarget)}
        >
          <MoreVertical {...ICON_SM} />
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={close}>
        {/* a setting rather than an action, so the menu stays open to show it ticked */}
        <MenuItem
          role="menuitemcheckbox"
          aria-checked={autoPlotLatest}
          onClick={() => onAutoPlotLatestChange(!autoPlotLatest)}
        >
          <ListItemIcon>
            <Checkbox
              size="small"
              checked={autoPlotLatest}
              tabIndex={-1}
              disableRipple
              sx={{ p: 0 }}
              slotProps={{ input: { "aria-hidden": true } }}
            />
          </ListItemIcon>
          <ListItemText>Auto-plot latest</ListItemText>
        </MenuItem>
        <Divider />
        <MenuItem
          disabled={selectedCount === 0}
          onClick={() => {
            close();
            onDeleteSelected();
          }}
          sx={{ color: "error.main" }}
        >
          <ListItemIcon sx={{ color: "inherit" }}>
            <ListX {...ICON_SM} />
          </ListItemIcon>
          <ListItemText>
            {selectedCount > 0 ? `Remove ${selectedCount} selected plot${selectedCount === 1 ? "" : "s"}…` : "Remove selected plots…"}
          </ListItemText>
        </MenuItem>
        <MenuItem
          disabled={!canClearServer}
          onClick={() => {
            close();
            onClearServer();
          }}
          sx={{ color: "error.main" }}
        >
          <ListItemIcon sx={{ color: "inherit" }}>
            <Trash2 {...ICON_SM} />
          </ListItemIcon>
          <ListItemText>Delete all plots…</ListItemText>
        </MenuItem>
      </Menu>
    </Stack>
  );
}
