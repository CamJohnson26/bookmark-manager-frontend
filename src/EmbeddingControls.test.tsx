import React from "react";
import {fireEvent, render, screen, waitFor} from "@testing-library/react";
import {EmbeddingControls} from "./EmbeddingControls";

const mockApi = jest.fn();
jest.mock("./dataAccess/workerApi/useEmbeddingsApi", () => ({useEmbeddingsApi: () => mockApi}));

beforeEach(() => mockApi.mockReset());

test("shows counts, queues an update, and refreshes counts", async () => {
    mockApi.mockResolvedValueOnce({ready: 2, pending: 1, error: 0})
        .mockResolvedValueOnce({queued: true})
        .mockResolvedValueOnce({ready: 2, pending: 3, error: 0});
    render(<EmbeddingControls total={3} eligible={2} />);
    expect(await screen.findByText("Embeddings: 2 ready / 2 bookmarks with summaries (3 total); 1 pending, 0 errors")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", {name: "Update Embeddings"}));
    expect(await screen.findByText("Embeddings: 2 ready / 2 bookmarks with summaries (3 total); 3 pending, 0 errors")).toBeInTheDocument();
    expect(mockApi.mock.calls[1][0]).toBe("bookmarks/embeddings/update");
});

test("offers retry after a count failure", async () => {
    mockApi.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ready: 1, pending: 0, error: 0});
    render(<EmbeddingControls total={3} eligible={2} />);
    expect(await screen.findByText("Embedding counts: offline")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", {name: "Retry"}));
    await waitFor(() => expect(screen.getByText("Embeddings: 1 ready / 2 bookmarks with summaries (3 total); 0 pending, 0 errors — count mismatch")).toBeInTheDocument());
});
