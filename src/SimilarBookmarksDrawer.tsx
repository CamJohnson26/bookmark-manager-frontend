import React, {useEffect, useRef, useState} from "react";
import {Alert, Box, Button, Drawer, Link, Stack, Typography} from "@mui/material";
import {SimilarResponse, summaryHash, useEmbeddingsApi} from "./dataAccess/workerApi/useEmbeddingsApi";

export interface Bookmark {
    id: number;
    url: string;
    title: string;
    summary: string | null;
    created_at: string;
}

type ValidatedResult = {id: number; similarity: number; summary: string};
const PAGE_SIZE = 30;

// Mounted with a key containing the source ID and summary so changes cancel old work.
const SimilarContent = ({bookmark, bookmarks, onClose}: {bookmark: Bookmark; bookmarks: Bookmark[]; onClose: () => void}) => {
    const api = useEmbeddingsApi();
    const bookmarksRef = useRef(bookmarks);
    bookmarksRef.current = bookmarks;
    const [results, setResults] = useState<ValidatedResult[]>([]);
    const [offset, setOffset] = useState(0);
    const [nextOffset, setNextOffset] = useState(0);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [status, setStatus] = useState("Preparing similar bookmarks...");
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout>;
        let queued = false;
        const started = Date.now();
        const run = async () => {
            try {
                if (!bookmark.summary || !bookmark.summary.trim()) throw new Error("This bookmark has no summary to embed.");
                const hash = await summaryHash(bookmark.summary);
                if (controller.signal.aborted) return;
                const query = new URLSearchParams({limit: String(PAGE_SIZE), offset: String(offset), summary_hash: hash});
                const load = async () => {
                    try {
                        const response = await api<SimilarResponse>(`bookmarks/${bookmark.id}/similar?${query}`, controller.signal);
                        if (controller.signal.aborted) return;
                        if (response.status === "ready") {
                            if (!Array.isArray(response.similar) || typeof response.has_more !== "boolean") throw new Error("Invalid similar bookmarks response.");
                            const candidates = response.similar;
                            const validated = await Promise.all(candidates.map(async candidate => {
                                const match = bookmarksRef.current.find(item => String(item.id) === String(candidate.url_id));
                                if (!match?.summary || match.id === bookmark.id || !candidate.summary_hash) return null;
                                const snapshot = match.summary;
                                if (await summaryHash(snapshot) !== candidate.summary_hash) return null;
                                return {id: match.id, similarity: candidate.similarity, summary: snapshot};
                            }));
                            if (controller.signal.aborted) return;
                            const valid = validated.filter((item): item is ValidatedResult => item !== null);
                            setResults(previous => offset === 0 ? valid : [...previous, ...valid.filter(item => !previous.some(existing => existing.id === item.id))]);
                            setNextOffset(offset + candidates.length);
                            setHasMore(response.has_more && candidates.length > 0);
                            setStatus("");
                            setError(null);
                            setLoading(false);
                            return;
                        }
                        if (response.status === "error" && attempt === 0) {
                            throw new Error(response.message || response.error || "Embedding failed. Retry to queue it again.");
                        }
                        if (["missing", "stale", "error"].includes(response.status) && !queued) {
                            await api(`bookmarks/${bookmark.id}/embedding`, controller.signal, {summary_hash: hash});
                            if (controller.signal.aborted) return;
                            queued = true;
                        } else if (!["pending", "missing", "stale", "error"].includes(response.status)) {
                            throw new Error(`Unexpected embedding status: ${response.status}`);
                        } else if (response.status === "error" && queued) {
                            throw new Error(response.message || response.error || "Embedding failed. Retry to queue it again.");
                        }
                        if (Date.now() - started > 120000) throw new Error("Embedding is taking longer than expected. Check worker logs or retry later.");
                        setStatus("Embedding is being prepared. Checking for results...");
                        timer = setTimeout(load, 3000);
                    } catch (err) {
                        if (!controller.signal.aborted) {
                            setError(err instanceof Error ? err.message : "Unable to find similar bookmarks.");
                            setLoading(false);
                        }
                    }
                };
                await load();
            } catch (err) {
                if (!controller.signal.aborted) {
                    setError(err instanceof Error ? err.message : "Unable to find similar bookmarks.");
                    setLoading(false);
                }
            }
        };
        setLoading(true);
        setError(null);
        void run();
        return () => { controller.abort(); clearTimeout(timer); };
    }, [api, bookmark.id, bookmark.summary, offset, attempt]);

    // A result is visible only while its current Hasura summary is the one we hashed.
    const visible = results.map(result => ({result, bookmark: bookmarks.find(item => item.id === result.id)}))
        .filter(item => item.bookmark && item.bookmark.summary === item.result.summary);

    return <Box sx={{boxSizing: "border-box", width: {xs: "100vw", sm: 480}, p: 2}} role="region" aria-label="Similar bookmarks">
        <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="h6">Similar bookmarks</Typography>
            <Button onClick={onClose}>Close</Button>
        </Stack>
        <Typography variant="subtitle1" sx={{mb: 2}}>{bookmark.title || bookmark.url}</Typography>
        {loading && <Typography aria-live="polite">{status || "Loading similar bookmarks..."}</Typography>}
        {error && <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => setAttempt(value => value + 1)}>Retry</Button>}>{error}</Alert>}
        {!loading && !error && visible.length === 0 && <Typography>No matching current summaries found{hasMore ? " on this page" : ""}.</Typography>}
        <Stack spacing={2} sx={{mt: 2}}>
            {visible.map(({result, bookmark: item}) => item && <Box key={result.id}>
                <Link href={item.url} target="_blank" rel="noopener noreferrer">{item.title || item.url}</Link>
                <Typography variant="body2">Similarity: {(result.similarity * 100).toFixed(1)}%</Typography>
                <Typography variant="body2" color="text.secondary">{result.summary.length > 200 ? `${result.summary.slice(0, 200)}…` : result.summary}</Typography>
            </Box>)}
        </Stack>
        {hasMore && <Button sx={{mt: 2}} disabled={loading || !!error} onClick={() => setOffset(nextOffset)}>Load more</Button>}
    </Box>;
};

export const SimilarBookmarksDrawer = ({bookmark, bookmarks, onClose}: {bookmark: Bookmark | null; bookmarks: Bookmark[]; onClose: () => void}) =>
    <Drawer anchor="right" open={!!bookmark} onClose={onClose}>
        {bookmark && <SimilarContent key={JSON.stringify([bookmark.id, bookmark.summary])} bookmark={bookmark} bookmarks={bookmarks} onClose={onClose} />}
    </Drawer>;
