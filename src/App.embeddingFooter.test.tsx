import React from "react";
import {fireEvent, render, screen, within} from "@testing-library/react";
import App from "./App";

jest.mock("@apollo/client", () => ({
    gql: () => ({}),
    useQuery: () => ({data: {url: mockBookmarks}, refetch: jest.fn()}),
}));
jest.mock("@auth0/auth0-react", () => ({
    useAuth0: () => ({isAuthenticated: true, isLoading: false, user: {nickname: "test"}, getAccessTokenSilently: jest.fn()}),
}));
jest.mock("./MarkdownRenderer", () => ({MarkdownRenderer: ({content}: {content: string}) => <>{content}</>}));
jest.mock("./dataAccess/workerApi/useBookmarksUpload", () => ({useBookmarksUpload: () => ({postData: jest.fn(), loading: false, error: null})}));
jest.mock("./dataAccess/workerApi/useBookmarkResummarize", () => ({useBookmarkResummarize: () => ({resummarize: jest.fn(), loading: false, error: null})}));
jest.mock("./dataAccess/workerApi/useEmbeddingsApi", () => ({
    useEmbeddingsApi: () => mockApi,
}));
const mockApi = jest.fn();
const exampleBookmark = {id: 1, title: "Example", url: "https://example.com", summary: "Summary", created_at: "2026-01-01"};
let mockBookmarks: typeof exampleBookmark[];

beforeEach(() => {
    mockBookmarks = [exampleBookmark];
    mockApi.mockResolvedValue({ready: 1, pending: 0, error: 0});
});

test("places embedding controls in the grid footer alongside pagination", async () => {
    render(<App />);
    const count = await screen.findByText("Embeddings: 1/1");
    const footer = count.closest(".MuiDataGrid-footerContainer");
    expect(footer).toBeInTheDocument();
    expect(within(footer as HTMLElement).getByRole("button", {name: "Update Embeddings"})).toBeInTheDocument();
    expect(within(footer as HTMLElement).getByText("Rows per page:")).toBeInTheDocument();
    expect(screen.getByRole("button", {name: "Search"})).toBeInTheDocument();
});

test("applies a column filter alongside search and keeps it when search is cleared", async () => {
    mockBookmarks = [exampleBookmark, {...exampleBookmark, id: 2, title: "Another", url: "https://another.test"}];
    render(<App />);

    fireEvent.click(screen.getByLabelText("Title column menu"));
    fireEvent.click(await screen.findByRole("menuitem", {name: "Filter"}));
    fireEvent.change(await screen.findByPlaceholderText("Filter value"), {target: {value: "Example"}});
    expect(await screen.findByText("1–1 of 1")).toBeInTheDocument();

    fireEvent.keyDown(screen.getByPlaceholderText("Filter value"), {key: "Escape"});
    fireEvent.change(screen.getByRole("textbox", {name: "Search bookmarks"}), {target: {value: "another.test"}});
    fireEvent.click(screen.getByRole("button", {name: "Search"}));
    expect(await screen.findByText("0–0 of 0")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", {name: "Clear"}));
    expect(await screen.findByText("1–1 of 1")).toBeInTheDocument();
});
