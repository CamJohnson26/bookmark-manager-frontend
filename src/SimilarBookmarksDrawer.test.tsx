import React from "react";
import {act, fireEvent, render, screen, waitFor} from "@testing-library/react";
import {Bookmark, SimilarBookmarksDrawer} from "./SimilarBookmarksDrawer";

const mockApi = jest.fn();
jest.mock("./dataAccess/workerApi/useEmbeddingsApi", () => ({
    useEmbeddingsApi: () => mockApi,
    summaryHash: async (summary: string) => `hash-${summary}`,
}));

const source: Bookmark = {id: 1, title: "Source", url: "https://source.test", summary: "source", created_at: ""};
const good: Bookmark = {id: 2, title: "Good match", url: "https://good.test", summary: "good", created_at: ""};
const stale: Bookmark = {id: 3, title: "Stale match", url: "https://stale.test", summary: "new", created_at: ""};
const renderDrawer = (bookmarks = [source, good, stale]) => render(<SimilarBookmarksDrawer bookmark={source} bookmarks={bookmarks} onClose={() => {}} />);

beforeEach(() => { mockApi.mockReset(); });

test("includes mobile padding within the viewport width", async () => {
    mockApi.mockResolvedValue({status: "ready", similar: [], has_more: false});
    renderDrawer();
    await screen.findByText("No matching current summaries found.");
    expect(screen.getByRole("region", {name: "Similar bookmarks"})).toHaveStyle({
        boxSizing: "border-box",
        padding: "16px",
    });
});

test("queues a stale source and polls, filtering stale results and paginating by raw results", async () => {
    mockApi.mockResolvedValueOnce({status: "stale"})
        .mockResolvedValueOnce({queued: true})
        .mockResolvedValueOnce({status: "ready", similar: [
            {url_id: 2, summary_hash: "hash-good", similarity: 0.91},
            {url_id: 3, summary_hash: "hash-old", similarity: 0.8},
        ], has_more: true})
        .mockResolvedValueOnce({status: "ready", similar: [], has_more: false});
    jest.useFakeTimers();
    renderDrawer();
    await waitFor(() => expect(mockApi).toHaveBeenCalledTimes(2));
    expect(mockApi.mock.calls[0][0]).toContain("limit=30&offset=0&summary_hash=hash-source");
    expect(mockApi.mock.calls[1][0]).toBe("bookmarks/1/embedding");
    expect(mockApi.mock.calls[1][2]).toEqual({summary_hash: "hash-source"});
    await act(async () => { jest.advanceTimersByTime(3000); });
    expect(await screen.findByText("Good match")).toBeInTheDocument();
    expect(screen.getByText("Similarity: 91.0%")).toBeInTheDocument();
    expect(screen.queryByText("Stale match")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", {name: "Load more"}));
    await waitFor(() => expect(mockApi.mock.calls[3][0]).toContain("offset=2"));
    jest.useRealTimers();
});

test("retries failed embeddings and hides results when a summary changes", async () => {
    mockApi.mockResolvedValueOnce({status: "error", message: "worker failed"})
        .mockResolvedValueOnce({status: "error"})
        .mockResolvedValueOnce({queued: true})
        .mockResolvedValueOnce({status: "ready", similar: [{url_id: 2, summary_hash: "hash-good", similarity: 0.5}], has_more: false});
    jest.useFakeTimers();
    const view = renderDrawer();
    expect(await screen.findByText("worker failed")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", {name: "Retry"}));
    await waitFor(() => expect(mockApi).toHaveBeenCalledTimes(3));
    await act(async () => { jest.advanceTimersByTime(3000); });
    expect(await screen.findByText("Good match")).toBeInTheDocument();
    view.rerender(<SimilarBookmarksDrawer bookmark={source} bookmarks={[source, {...good, summary: "changed"}]} onClose={() => {}} />);
    expect(screen.queryByText("Good match")).not.toBeInTheDocument();
    jest.useRealTimers();
});

test("cancels the old request when the source changes", async () => {
    let resolveOld: (value: unknown) => void = () => {};
    mockApi.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }))
        .mockResolvedValueOnce({status: "ready", similar: [], has_more: false});
    const view = renderDrawer();
    await waitFor(() => expect(mockApi).toHaveBeenCalledTimes(1));
    const oldSignal: AbortSignal = mockApi.mock.calls[0][1];
    view.rerender(<SimilarBookmarksDrawer bookmark={good} bookmarks={[source, good]} onClose={() => {}} />);
    await waitFor(() => expect(mockApi).toHaveBeenCalledTimes(2));
    expect(oldSignal.aborted).toBe(true);
    await act(async () => resolveOld({status: "ready", similar: [{url_id: 2, summary_hash: "hash-good", similarity: 1}], has_more: false}));
    expect(screen.queryByText("Similarity: 100.0%")).not.toBeInTheDocument();
});
