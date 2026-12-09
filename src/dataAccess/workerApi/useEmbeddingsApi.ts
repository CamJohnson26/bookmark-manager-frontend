import {useCallback} from "react";
import {useAuth0} from "@auth0/auth0-react";

export interface EmbeddingCount {
    ready: number;
    pending: number;
    error: number;
}

export interface SimilarResult {
    url_id: number;
    similarity: number;
    summary_hash: string;
}

export interface SimilarResponse {
    status: string;
    similar?: SimilarResult[];
    has_more?: boolean;
    message?: string;
    error?: string;
}

export const summaryHash = async (summary: string): Promise<string> => {
    if (!globalThis.crypto?.subtle) throw new Error("Summary hashing requires a secure browser context (HTTPS).");
    const hash = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(summary));
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
};

export const useEmbeddingsApi = () => {
    const {getAccessTokenSilently} = useAuth0();
    return useCallback(async <T,>(path: string, signal: AbortSignal, body?: object): Promise<T> => {
        const base = process.env.REACT_APP_WORKER_API_URL;
        if (!base) throw new Error("Worker API URL is not configured.");
        const token = await getAccessTokenSilently({authorizationParams: {audience: base}});
        if (signal.aborted) throw new DOMException("Request cancelled", "AbortError");
        const response = await fetch(`${base.replace(/\/+$/, "")}/${path}`, {
            method: body === undefined ? "GET" : "POST",
            headers: {Authorization: `Bearer ${token}`, "Content-Type": "application/json"},
            body: body === undefined ? undefined : JSON.stringify(body),
            cache: "no-store",
            signal,
        });
        if (!response.ok) {
            let message = `Worker API request failed (${response.status}).`;
            try {
                const data = await response.json();
                if (typeof data.message === "string") message = data.message;
                else if (typeof data.error === "string") message = data.error;
            } catch { /* Preserve the HTTP status when the body is not JSON. */ }
            throw new Error(message);
        }
        return response.json() as Promise<T>;
    }, [getAccessTokenSilently]);
};
