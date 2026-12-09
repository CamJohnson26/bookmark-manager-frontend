import React, {useEffect, useState} from "react";
import {Alert, Button, Snackbar, Stack, Tooltip, Typography} from "@mui/material";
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

    return <Stack spacing={0.5} sx={{px: 1, py: 0.5, minWidth: 0}}>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
            <Tooltip describeChild title={`${eligible} of ${total} bookmarks have summaries. Counts do not guarantee embeddings are current.`}>
                <Typography variant="body2" aria-live="polite">
                    {counts ? `Embeddings: ${counts.ready}/${total}${counts.pending ? ` · ${counts.pending} pending` : ""}${counts.error ? ` · ${counts.error} failed` : ""}` : error ? "Embeddings unavailable" : "Embeddings: …"}
                </Typography>
            </Tooltip>
            <Button variant="outlined" size="small" disabled={updating} onClick={() => void queueUpdate()}>
                {updating ? "Queuing..." : "Update Embeddings"}
            </Button>
        </Stack>
        {error && <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => setRefresh(value => value + 1)}>Retry</Button>}>Count failed: {error}</Alert>}
        {updateError && <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void queueUpdate()}>Retry</Button>}>Update failed: {updateError}</Alert>}
        <Snackbar open={queued} autoHideDuration={4000} onClose={() => setQueued(false)} message="Embedding update queued" />
    </Stack>;
};
