import React from "react";
import {fireEvent, render, screen, waitFor} from "@testing-library/react";
import {EmbeddingControls} from "./EmbeddingControls";

const mockApi = jest.fn();
jest.mock("./dataAccess/workerApi/useEmbeddingsApi", () => ({useEmbeddingsApi: () => mockApi}));

beforeEach(() => mockApi.mockReset());

test("shows compact counts, queues an update, and refreshes counts", async () => {
    mockApi.mockResolvedValueOnce({ready: 2, pending: 1, error: 0})
        .mockResolvedValueOnce({queued: true})
        .mockResolvedValueOnce({ready: 2, pending: 3, error: 0});
    render(<EmbeddingControls total={3} eligible={2} />);
    expect(await screen.findByText("Embeddings: 2/3 · 1 pending")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", {name: "Update Embeddings"}));
    expect(await screen.findByText("Embeddings: 2/3 · 3 pending")).toBeInTheDocument();
    expect(screen.getByText("Embedding update queued")).toBeInTheDocument();
    expect(mockApi.mock.calls[1][0]).toBe("bookmarks/embeddings/update");
});

test("shows failed counts without zero-value noise", async () => {
    mockApi.mockResolvedValue({ready: 1, pending: 0, error: 2});
    render(<EmbeddingControls total={3} eligible={2} />);
    expect(await screen.findByText("Embeddings: 1/3 · 2 failed")).toBeInTheDocument();
});

test("offers retry after a count failure", async () => {
    mockApi.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ready: 1, pending: 0, error: 0});
    render(<EmbeddingControls total={3} eligible={2} />);
    expect(await screen.findByText("Count failed: offline")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", {name: "Retry"}));
    await waitFor(() => expect(screen.getByText("Embeddings: 1/3")).toBeInTheDocument());
});

test("shows update errors with a retry", async () => {
    mockApi.mockResolvedValueOnce({ready: 1, pending: 0, error: 0})
        .mockRejectedValueOnce(new Error("queue offline"))
        .mockResolvedValueOnce({queued: true})
        .mockResolvedValueOnce({ready: 1, pending: 1, error: 0});
    render(<EmbeddingControls total={3} eligible={2} />);
    await screen.findByText("Embeddings: 1/3");
    fireEvent.click(screen.getByRole("button", {name: "Update Embeddings"}));
    expect(await screen.findByText("Update failed: queue offline")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", {name: "Retry"}));
    expect(await screen.findByText("Embeddings: 1/3 · 1 pending")).toBeInTheDocument();
});
