// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { GridPage, GridRequest } from "../src/contract.ts";
import { DataGrid, defineColumns, type DataGridProps } from "../src/index.ts";

type Row = { id: string; name: string; n: number };
const TOTAL = 100_000;
const ROW_HEIGHT = 40;
const columns = defineColumns<Row>([
  { field: "name", headerName: "Name", editable: true },
  { field: "n", headerName: "N", type: "number" },
]);

/** A pretend API over 100,000 rows: sorts by n, pages. */
function serve(request: GridRequest, total = TOTAL): GridPage<Row> {
  const desc = request.sort[0]?.desc;
  const start = request.page * request.pageSize;
  const end = Math.min(total, start + request.pageSize);
  const rows: Row[] = [];
  for (let i = start; i < end; i++) {
    const n = desc ? total - 1 - i : i;
    rows.push({ id: String(n), name: `Row ${n}`, n });
  }
  return { rows, rowCount: total };
}

type Call = { request: GridRequest; signal: AbortSignal };

/** A data source that answers at once, or only when the test says (`hold`). */
function source(options: { hold?: boolean; fail?: (r: GridRequest) => boolean } = {}) {
  const calls: Call[] = [];
  const waiting: (() => void)[] = [];
  const fetchRows = vi.fn((request: GridRequest, signal: AbortSignal) => {
    calls.push({ request, signal });
    return new Promise<GridPage<Row>>((resolve, reject) => {
      const answer = () =>
        options.fail?.(request) ? reject(new Error("Server is down")) : resolve(serve(request));
      if (options.hold) waiting.push(answer);
      else answer();
    });
  });
  return {
    fetchRows,
    calls,
    blocks: () => calls.map((c) => c.request.page),
    /** Answers every request held so far. */
    release: async () => {
      await act(async () => {
        for (const answer of waiting.splice(0)) answer();
      });
    },
  };
}

const grid = (props: Partial<DataGridProps<Row>>) =>
  render(
    <DataGrid
      aria-label="Rows"
      columns={columns}
      getRowId={(r) => r.id}
      paginationMode="lazy"
      {...props}
    />,
  );

const scroller = () => screen.getByRole("grid").parentElement!;
/** Scrolls the grid as a person would (jsdom has no layout: set the offset, fire scroll). */
const scrollToRow = (row: number) => {
  const el = scroller();
  el.scrollTop = row * ROW_HEIGHT;
  fireEvent.scroll(el);
};
/** Lets keyboard moves scroll the grid too. */
const followScrollTo = () => {
  const el = scroller();
  Object.defineProperty(el, "scrollHeight", {
    configurable: true,
    // The header and the rows.
    get: () => ROW_HEIGHT + Number.parseFloat(screen.getAllByRole("rowgroup")[1]!.style.height || "0"),
  });
  el.scrollTo = ((options: ScrollToOptions) => {
    el.scrollTop = options.top ?? el.scrollTop;
    fireEvent.scroll(el);
  }) as typeof el.scrollTo;
};
const names = () =>
  screen
    .getAllByRole("row")
    .filter((r) => !r.hasAttribute("data-placeholder"))
    .map((row) => within(row).queryAllByRole("gridcell").find((c) => c.textContent)?.textContent)
    .filter(Boolean);
const placeholders = () =>
  screen.getAllByRole("row").filter((r) => r.getAttribute("aria-busy") === "true");
const cellAt = (row: number, col: number) =>
  screen.getByRole("grid").querySelector<HTMLElement>(`[data-row="${row}"][data-col="${col}"]`);
/** Fake timers only: a faked clock would run ahead of the real one for later tests. */
const fakeTimers = () =>
  vi.useFakeTimers({
    shouldAdvanceTime: true,
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"],
  });
const settle = () => act(() => vi.advanceTimersByTimeAsync(200));

// test/setup.ts makes every element 600px tall; rows are measured, so give them their height.
const offsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight")!;
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return this.hasAttribute("data-index") ? ROW_HEIGHT : offsetHeight.get!.call(this);
    },
  });
});
afterAll(() => {
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", offsetHeight);
});

afterEach(async () => {
  // Let timers started under fake time finish (other code keeps state until they do).
  if (vi.isFakeTimers()) await act(() => vi.runOnlyPendingTimersAsync());
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('paginationMode="lazy"', () => {
  it("asks for block 0 first, then the block ahead; the scrollbar covers every row", async () => {
    const api = source();
    grid({ dataSource: { fetchRows: api.fetchRows } });
    await waitFor(() => expect(names()[0]).toBe("Row 0"));
    expect(api.calls[0]!.request).toMatchObject({ page: 0, pageSize: 100 });
    await waitFor(() => expect(api.blocks()).toEqual([0, 1]));
    expect(screen.getByRole("grid").getAttribute("aria-rowcount")).toBe(String(TOTAL + 1));
    expect(screen.getByText("100,000 rows")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Next page" })).toBeNull();
    const body = screen.getAllByRole("rowgroup")[1]!;
    expect(body.style.height).toBe(`${TOTAL * ROW_HEIGHT}px`);
  });

  it("jumping to the middle shows placeholders first, then that block's rows", async () => {
    const api = source({ hold: true });
    grid({ dataSource: { fetchRows: api.fetchRows, blockSize: 50 } });
    await api.release();
    await waitFor(() => expect(names()[0]).toBe("Row 0"));
    await api.release();

    act(() => scrollToRow(50_000));
    expect(placeholders().length).toBeGreaterThan(10);
    expect(placeholders()[0]!.getAttribute("aria-rowindex")).toBe(String(50_000 - 8 + 2));
    await waitFor(() => expect(api.blocks()).toContain(1000));
    // Placeholders have nothing to click, tick or edit.
    expect(within(placeholders()[0]!).queryByRole("checkbox")).toBeNull();
    await api.release();
    await waitFor(() => expect(names()).toContain("Row 50000"));
    expect(screen.getByRole("row", { name: /Row 50000/ }).getAttribute("aria-rowindex")).toBe(
      String(50_002),
    );
  });

  it("asks for nothing while scrolling fast, then only for where it stopped", async () => {
    fakeTimers();
    const api = source();
    grid({ dataSource: { fetchRows: api.fetchRows } });
    await waitFor(() => expect(api.blocks()).toEqual([0, 1]));
    await settle();

    act(() => scrollToRow(20_000)); // the first move after a pause loads at once
    act(() => scrollToRow(40_000));
    act(() => scrollToRow(60_000));
    act(() => scrollToRow(80_000));
    expect(api.blocks().filter((b) => b > 1)).toEqual([200, 201]);
    await settle();
    expect(api.blocks().filter((b) => b > 201)).toEqual([800, 801]);
  });

  it("runs at most two requests at once, and aborts blocks scrolled away from", async () => {
    fakeTimers();
    const api = source({ hold: true });
    grid({ dataSource: { fetchRows: api.fetchRows, blockSize: 5 } });
    await api.release();
    await waitFor(() => expect(names()[0]).toBe("Row 0"));
    await settle();
    // The view holds blocks 0-4 (and overscan): two at a time.
    const inFlight = () => api.calls.filter((c) => !c.signal.aborted).length - 1;
    expect(inFlight()).toBe(2);

    act(() => scrollToRow(50_000));
    await settle();
    const early = api.calls.filter((c) => c.request.page < 100);
    expect(early.slice(1).every((c) => c.signal.aborted)).toBe(true);
    expect(api.calls.filter((c) => !c.signal.aborted && c.request.page >= 100)).toHaveLength(2);
  });

  it("keeps at most maxBlocks blocks", async () => {
    fakeTimers();
    const api = source();
    grid({ dataSource: { fetchRows: api.fetchRows, maxBlocks: 3 } });
    await waitFor(() => expect(names()[0]).toBe("Row 0"));
    for (const row of [10_000, 20_000, 30_000]) {
      await settle();
      act(() => scrollToRow(row));
      await waitFor(() => expect(names()).toContain(`Row ${row}`));
    }
    await settle();
    act(() => scrollToRow(0));
    expect(placeholders().length).toBeGreaterThan(10); // block 0 was dropped
    await waitFor(() => expect(names()[0]).toBe("Row 0"));
    expect(api.blocks().filter((b) => b === 0)).toHaveLength(2);
  });

  it("a new sort drops the blocks and starts over from block 0 at the top", async () => {
    const user = userEvent.setup();
    const api = source();
    grid({ dataSource: { fetchRows: api.fetchRows } });
    await waitFor(() => expect(names()[0]).toBe("Row 0"));
    followScrollTo();
    act(() => scrollToRow(50_000));
    await waitFor(() => expect(names()).toContain("Row 50000"));

    const header = screen.getAllByRole("columnheader").find((h) => within(h).queryByText("N"))!;
    await user.click(within(header).getByText("N"));
    await user.click(within(header).getByText("N"));
    // Back at the top of the new list, starting with its block 0.
    await waitFor(() => expect(names()[0]).toBe(`Row ${TOTAL - 1}`));
    const sorted = api.calls.filter((c) => c.request.sort[0]?.desc);
    expect(sorted[0]!.request.page).toBe(0);
    expect(sorted.every((c) => c.request.page <= 1)).toBe(true);
  });

  it("grows a list whose count is unknown, and stops at a short block", async () => {
    const fetchRows = vi.fn(async (request: GridRequest): Promise<GridPage<Row>> => {
      const page = serve(request, 250);
      return { ...page, rowCount: request.page * request.pageSize + page.rows.length, rowCountUnknown: true };
    });
    grid({ dataSource: { fetchRows } });
    // Blocks 0 and 1 came back full: one more block of room each time.
    await waitFor(() => expect(screen.getByText("300+ rows")).toBeTruthy());
    act(() => scrollToRow(240));
    await waitFor(() => expect(screen.getByText("250 rows")).toBeTruthy());
    expect(screen.getByRole("grid").getAttribute("aria-rowcount")).toBe("251");
  });

  it("shows a failed block in place with Try again, which retries only that block", async () => {
    const user = userEvent.setup();
    let failing = true;
    const api = source({ fail: (r) => failing && r.page === 500 });
    grid({ dataSource: { fetchRows: api.fetchRows } });
    await waitFor(() => expect(names()[0]).toBe("Row 0"));
    act(() => scrollToRow(50_000));
    expect(await screen.findByText("Couldn't load rows 50,001–50,100")).toBeTruthy();
    expect(screen.getAllByText(/Couldn't load rows/)).toHaveLength(1);
    expect(screen.getByText("Couldn't refresh the rows.")).toBeTruthy(); // the banner
    const before = api.blocks().length;

    failing = false;
    const row = screen.getByText("Couldn't load rows 50,001–50,100").closest('[role="row"]')!;
    await user.click(within(row as HTMLElement).getByRole("button", { name: /Try again/ }));
    await waitFor(() => expect(names()).toContain("Row 50000"));
    expect(api.blocks().slice(before)).toEqual([500]);
    expect(screen.queryByText("Couldn't refresh the rows.")).toBeNull();
  });

  it("keeps selected ids across blocks; selection.rows holds the loaded ones", async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const api = source();
    grid({ dataSource: { fetchRows: api.fetchRows }, checkboxSelection: true, onSelectionChange });
    await waitFor(() => expect(names()).toContain("Row 0"));
    const tick = (name: string) =>
      user.click(within(screen.getByRole("row", { name: new RegExp(`${name}\\b`) })).getByRole("checkbox"));
    await tick("Row 1");
    act(() => scrollToRow(50_000));
    await waitFor(() => expect(names()).toContain("Row 50001"));
    await tick("Row 50001");
    const selection = onSelectionChange.mock.lastCall![0];
    expect(selection.ids).toEqual(["1", "50001"]);
    expect(selection.rows.map((r: Row) => r.id)).toEqual(["1", "50001"]);
  });

  it("Select all matching selects every row, and blocks arrive ticked", async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const api = source();
    grid({
      dataSource: { fetchRows: api.fetchRows },
      checkboxSelection: true,
      selectAllMatching: true,
      onSelectionChange,
    });
    await waitFor(() => expect(names()).toContain("Row 1"));
    await user.click(within(screen.getByRole("row", { name: /Row 1\b/ })).getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Select all 100,000" }));
    expect(onSelectionChange.mock.lastCall![0]).toMatchObject({ allMatching: true, matchingCount: TOTAL });
    act(() => scrollToRow(50_000));
    await waitFor(() => expect(names()).toContain("Row 50000"));
    await waitFor(() =>
      expect(screen.getByRole("row", { name: /Row 50000\b/ }).getAttribute("aria-selected")).toBe("true"),
    );
  });

  it("Ctrl+End goes to the last row, loads its block and focuses it", async () => {
    const user = userEvent.setup();
    const api = source({ hold: true });
    grid({ dataSource: { fetchRows: api.fetchRows } });
    await api.release();
    await waitFor(() => expect(names()[0]).toBe("Row 0"));
    followScrollTo();
    act(() => cellAt(0, 1)!.focus());
    await user.keyboard("{Control>}{End}{/Control}");
    // A placeholder cell has focus while the block loads.
    await waitFor(() => expect(document.activeElement).toBe(cellAt(TOTAL - 1, 2)));
    expect(document.activeElement!.closest("[data-placeholder]")).toBeTruthy();
    await waitFor(() => expect(api.blocks()).toContain(999));
    await api.release();
    await waitFor(() => expect(names()).toContain(`Row ${TOTAL - 1}`));
    // Focus moved to the real cell in the same place.
    expect(document.activeElement).toBe(cellAt(TOTAL - 1, 2));
    expect(document.activeElement!.closest("[data-placeholder]")).toBeNull();
    expect(document.activeElement!.textContent).toBe("99,999");
  });

  it("keeps the keyboard on a placeholder row and its real row when the block lands", async () => {
    const user = userEvent.setup();
    const api = source({ hold: true });
    grid({ dataSource: { fetchRows: api.fetchRows, blockSize: 10 } });
    await api.release();
    await waitFor(() => expect(names()[0]).toBe("Row 0"));
    act(() => cellAt(9, 1)!.focus());
    // Row 10's block (the look-ahead) hasn't answered yet.
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(document.activeElement).toBe(cellAt(11, 1));
    expect(document.activeElement!.closest("[data-placeholder]")).toBeTruthy();
    await api.release();
    await waitFor(() => expect(cellAt(11, 1)!.textContent).toBe("Row 11"));
    expect(document.activeElement).toBe(cellAt(11, 1));
  });

  it("keeps an edited value when its block is dropped and loaded again", async () => {
    const user = userEvent.setup();
    let save!: () => void;
    const onCellEdit = vi.fn(() => new Promise<void>((resolve) => (save = resolve)));
    const api = source();
    grid({ dataSource: { fetchRows: api.fetchRows, maxBlocks: 3 }, onCellEdit });
    await waitFor(() => expect(names()[0]).toBe("Row 0"));
    await user.dblClick(cellAt(0, 1)!);
    await user.keyboard("{Control>}a{/Control}Edited{Enter}");
    expect(cellAt(0, 1)!.textContent).toBe("Edited");
    fakeTimers();
    for (const row of [10_000, 20_000, 30_000, 0]) {
      await settle();
      act(() => scrollToRow(row));
      await waitFor(() => expect(names()).toContain(`Row ${row + 1}`));
    }
    expect(api.blocks().filter((b) => b === 0)).toHaveLength(2);
    expect(cellAt(0, 1)!.textContent).toBe("Edited");
    await act(async () => save());
  });

  it("aborts everything when it goes away", async () => {
    const api = source({ hold: true });
    const { unmount } = grid({ dataSource: { fetchRows: api.fetchRows } });
    await waitFor(() => expect(api.calls).toHaveLength(1));
    unmount();
    expect(api.calls[0]!.signal.aborted).toBe(true);
  });

  it("offers Loaded rows and All matching in the export menu", async () => {
    const user = userEvent.setup();
    const api = source();
    grid({ dataSource: { fetchRows: api.fetchRows } });
    await waitFor(() => expect(api.blocks()).toEqual([0, 1]));
    await user.click(screen.getByRole("button", { name: "Export" }));
    expect(await screen.findAllByRole("menuitem", { name: /Loaded rows \(200 rows\)/ })).toHaveLength(2);
    expect(screen.getAllByRole("menuitem", { name: /All matching/ })).toHaveLength(2);
    expect(screen.queryByRole("menuitem", { name: /This page/ })).toBeNull();
  });

  it("works like infinite without a data source, with a warning in development", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const onRequestChange = vi.fn();
    const page = serve({ page: 0, pageSize: 25, sort: [], filters: { logic: "and", items: [] }, search: "" });
    grid({ rows: page.rows, rowCount: 100, onRequestChange });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('paginationMode="lazy" needs a dataSource'));
    expect(screen.getByText("25 of 100 rows loaded")).toBeTruthy();
    await waitFor(() =>
      expect(onRequestChange).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 })),
    );
  });
});
