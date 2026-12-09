import {useState} from "react";
import {useAuth0} from "@auth0/auth0-react";
import axios from "axios";

export const useBookmarkResummarize = () => {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const {getAccessTokenSilently, isLoading: auth0Loading} = useAuth0();

    const resummarize = async (url: string) => {
        if (auth0Loading) {
            const message = 'Authentication is still loading';
            setError(message);
            throw new Error(message);
        }

        setLoading(true);
        setError(null);

        try {
            const token = await getAccessTokenSilently({
                authorizationParams: {
                    audience: process.env.REACT_APP_WORKER_API_URL,
                }
            })

            const response = await axios.post(`${process.env.REACT_APP_WORKER_API_URL}bookmarks/resummarize`, {url}, {
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
            })

            return response.data;
        } catch (err) {
            console.error('Error:', err);
            const message = axios.isAxiosError(err)
                ? err.response?.data?.message ?? err.message
                : err instanceof Error ? err.message : 'An error occurred while queueing the summary';
            setError(message);
            throw err;
        } finally {
            setLoading(false);
        }
    }

    return {
        resummarize,
        loading,
        error
    }
}
