import React, {useEffect, useState} from "react";
import {Alert, Button, Stack, Typography} from "@mui/material";
import {EmbeddingCount, useEmbeddingsApi} from "./dataAccess/workerApi/useEmbeddingsApi";

export const EmbeddingControls = ({total, eligible}: {total: number; eligible: number}) => {
    const api = useEmbeddingsApi();
    const [counts, setCounts] = useState<EmbeddingCount | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [updateError, setUpdateError] = useState<string | null>(null);
    const [updating, setUpdating] = useState(false);
    const [refresh, setRefresh] = useState(0);
    const [queued, setQueued] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout>;
        const load = async () => {
            try {
                const result = await api<EmbeddingCount>("bookmarks/embeddings/count", controller.signal);
                if (!controller.signal.aborted) {
                    setCounts(result);
                    setError(null);
                    timer = setTimeout(load, 10000);
                }
            } catch (err) {
                if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load embedding counts.");
            }
        };
        void load();
        return () => { controller.abort(); clearTimeout(timer); };
    }, [api, refresh]);

    const queueUpdate = async () => {
        setUpdating(true);
        setUpdateError(null);
        try {
            await api("bookmarks/embeddings/update", new AbortController().signal, {});
            setQueued(true);
            setRefresh(value => value + 1);
        } catch (err) {
            setUpdateError(err instanceof Error ? err.message : "Unable to update embeddings.");
        } finally {
            setUpdating(false);
        }
    };

    return <Stack spacing={1} sx={{px: 1, pb: 1}}>
        <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap">
            <Typography aria-live="polite">
                {counts ? `Embeddings: ${counts.ready} ready / ${eligible} bookmarks with summaries (${total} total); ${counts.pending} pending, ${counts.error} errors${counts.ready !== eligible ? " — count mismatch" : ""}` : error ? "Embedding counts unavailable" : "Loading embedding counts..."}
            </Typography>
            <Button variant="outlined" size="small" disabled={updating} onClick={() => void queueUpdate()}>
                {updating ? "Queuing..." : "Update Embeddings"}
            </Button>
        </Stack>
        {queued && <Typography variant="body2">Embedding update queued. Counts refresh automatically; check worker logs for completion.</Typography>}
        {error && <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => setRefresh(value => value + 1)}>Retry</Button>}>Embedding counts: {error}</Alert>}
        {updateError && <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void queueUpdate()}>Retry</Button>}>{updateError}</Alert>}
    </Stack>;
};
