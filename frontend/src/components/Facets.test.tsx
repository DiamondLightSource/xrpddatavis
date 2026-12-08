import type { ComponentProps } from "react";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithTheme } from "../test/render";
import { Facets } from "./Facets";

const typeOptions = [
  { value: "gr", label: "GR", count: 1 },
  { value: "pxrd", label: "PXRD", count: 2 },
];
const statusOptions = [
  { value: "all", label: "All", count: 3 },
  { value: "pinned", label: "Pinned", count: 1 },
  { value: "fit", label: "With fit", count: 2 },
];
const letters = ["a", "b", "c", "d"].map((v) => ({ value: v, label: v.toUpperCase(), count: 1 }));

function setup(props: Partial<ComponentProps<typeof Facets>> = {}) {
  const onTypesChange = vi.fn();
  const onFilenumberQueryChange = vi.fn();
  const onStatusChange = vi.fn();
  renderWithTheme(
    <Facets
      typeOptions={typeOptions}
      dataTypes={[]}
      onTypesChange={onTypesChange}
      filenumberQuery=""
      filenumberQueryValid
      onFilenumberQueryChange={onFilenumberQueryChange}
      statusOptions={statusOptions}
      status="all"
      onStatusChange={onStatusChange}
      {...props}
    />,
  );
  return { onTypesChange, onFilenumberQueryChange, onStatusChange };
}

const typeSelect = () => screen.getByRole("combobox", { name: /Filter by data type/ });
const statusSelect = () => screen.getByRole("combobox", { name: "Show" });
const fileSearch = () => screen.getByRole("searchbox", { name: /Filter by scan number/ });

describe("Facets", () => {
  it("shows All while nothing is selected", () => {
    setup();
    expect(typeSelect()).toHaveTextContent("All");
    expect(fileSearch()).toHaveValue("");
  });

  it("lists the options with counts and ticked state", async () => {
    setup({ dataTypes: ["pxrd"] });
    await userEvent.click(typeSelect());

    const options = within(screen.getByRole("listbox")).getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["GR1", "PXRD2"]);
    expect(within(options[0]).getByRole("checkbox")).not.toBeChecked();
    expect(within(options[1]).getByRole("checkbox")).toBeChecked();
  });

  it("reports the full new selection when an option is added or removed", async () => {
    const { onTypesChange } = setup({ dataTypes: ["gr"] });
    await userEvent.click(typeSelect());

    await userEvent.click(screen.getByRole("option", { name: /PXRD/ }));
    expect(onTypesChange).toHaveBeenLastCalledWith(["gr", "pxrd"]);

    await userEvent.click(screen.getByRole("option", { name: /GR/ }));
    expect(onTypesChange).toHaveBeenLastCalledWith([]);
  });

  it("reports the file number search text", async () => {
    const { onTypesChange, onFilenumberQueryChange } = setup();
    await userEvent.type(fileSearch(), "3");

    expect(onFilenumberQueryChange).toHaveBeenCalledWith("3");
    expect(onTypesChange).not.toHaveBeenCalled();
  });

  it("marks an unreadable file number search as invalid", () => {
    setup({ filenumberQuery: "x", filenumberQueryValid: false });
    expect(fileSearch()).toHaveAttribute("aria-invalid", "true");
  });

  it("accepts a plain string value, as a browser autofill would send", () => {
    const { onTypesChange } = setup();
    const native = typeSelect().parentElement!.querySelector("input.MuiSelect-nativeInput")!;
    fireEvent.change(native, { target: { value: "gr" } });
    expect(onTypesChange).toHaveBeenCalledWith(["gr"]);
  });

  it("names up to three selections", () => {
    setup({ typeOptions: letters, dataTypes: ["a", "b", "c"] });
    expect(typeSelect()).toHaveTextContent("A, B, C");
  });

  it("counts the selections when there are more than three", () => {
    setup({ typeOptions: letters, dataTypes: ["a", "b", "c", "d"] });
    expect(typeSelect()).toHaveTextContent("4 selected");
  });

  it("falls back to the raw value for a selection with no matching option", () => {
    setup({ dataTypes: ["mystery"] });
    expect(typeSelect()).toHaveTextContent("mystery");
  });

  it("stays in the row, disabled, with a dash when there is nothing to choose", () => {
    setup({ typeOptions: [] });
    expect(typeSelect()).toHaveAttribute("aria-disabled", "true");
    expect(typeSelect()).toHaveTextContent("–");
  });

  it("shows a lone option as the value, disabled", () => {
    setup({ typeOptions: [{ value: "gr", label: "GR", count: 3 }] });
    expect(typeSelect()).toHaveAttribute("aria-disabled", "true");
    expect(typeSelect()).toHaveTextContent("GR");
  });

  it("picks one status at a time, with counts in the menu", async () => {
    const { onStatusChange } = setup();
    expect(statusSelect()).toHaveTextContent("All");

    await userEvent.click(statusSelect());
    expect(within(screen.getByRole("listbox")).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "All3",
      "Pinned1",
      "With fit2",
    ]);

    await userEvent.click(screen.getByRole("option", { name: /With fit/ }));
    expect(onStatusChange).toHaveBeenCalledWith("fit");
  });

  it("shows only the label of the chosen status, without its count", () => {
    setup({ status: "pinned" });
    expect(statusSelect()).toHaveTextContent(/^Pinned$/);
  });

  it("disables the status filter when there is only All to pick", () => {
    setup({ statusOptions: [{ value: "all", label: "All", count: 2 }] });
    expect(statusSelect()).toHaveAttribute("aria-disabled", "true");
  });
});
