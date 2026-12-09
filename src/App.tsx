import React, { useState, useEffect } from "react";
import "./App.css";
import { gql, useQuery } from "@apollo/client";
import { GridRowsProp, GridColDef, DataGrid } from "@mui/x-data-grid";
import {MarkdownRenderer} from "./MarkdownRenderer";
import LoginButton from "./LoginButton";
import {useAuth0} from "@auth0/auth0-react";
import LogoutButton from "./LogoutButton";
import {CJDialog} from "./screens/CJDialog";
import {ImportText} from "./utilities/ImportText";
import {useBookmarksUpload} from "./dataAccess/workerApi/useBookmarksUpload";
import {useBookmarkResummarize} from "./dataAccess/workerApi/useBookmarkResummarize";
import {Button, Stack, TextField, Tooltip} from "@mui/material";
import {EmbeddingControls} from "./EmbeddingControls";
import {Bookmark, SimilarBookmarksDrawer} from "./SimilarBookmarksDrawer";

const URL_QUERY = gql`
  query MyQuery {
    url {
      id
      title
      url
      summary
      created_at
    }
  }
`;

function App() {
  const { data, refetch } = useQuery(URL_QUERY);
  const [windowWidth, setWindowWidth] = useState(window.innerWidth);
  const [similarId, setSimilarId] = useState<number | null>(null);

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const urls = data?.url || [];

  const rows: GridRowsProp<Bookmark> = urls;

  // Calculate Summary column width based on screen size
  // Reserve space for other columns: ID(120) + Title(500) + URL(300) + Created At(150) + Actions(300) = 1370px
  // Use remaining space for Summary, with minimum of 300px and maximum based on screen width
  const summaryWidth = Math.max(300, windowWidth - 1370 - 100); // 100px for padding/scrollbar

  const columns: GridColDef<Bookmark>[] = [
    { field: "id", headerName: "ID", width: 120, resizable: true, filterable: true },
    { field: "title", headerName: "Title", width: 500, resizable: true , filterable: true, 
      renderCell: (params) => (
        <div style={{ whiteSpace: 'normal', wordWrap: 'break-word', lineHeight: '1.2' }}>
          {params.value}
        </div>
      )
    },
    { field: "url", headerName: "URL", width: 300, resizable: true, filterable: true,
      renderCell: (params) => (<a href={params.row.url}>{params.row.url}</a>)},
    { field: "summary", headerName: "Summary", width: summaryWidth, resizable: true, filterable: true,
      renderCell: (params) => (
        <MarkdownRenderer content={params.value} />
      )
    },
    { field: "created_at", headerName: "Created At", width: 150, resizable: true , filterable: true},
    { field: "resummarize", headerName: "", width: 150, sortable: false, filterable: false,
      renderCell: (params) => (<ResummarizeButton url={params.row.url} />)},
    { field: "similar", headerName: "", width: 150, sortable: false, filterable: false,
      renderCell: (params) => (<Button variant="outlined" size="small" disabled={!params.row.summary?.trim()} onClick={() => setSimilarId(params.row.id)}>Find similar</Button>)},
  ];
  const { isAuthenticated } = useAuth0();
  const [searchText, setSearchText] = useState("");
  const [appliedSearchText, setAppliedSearchText] = useState("");

  const handleSearch = () => setAppliedSearchText(searchText.trim());
  const handleClearSearch = () => {
    setSearchText("");
    setAppliedSearchText("");
  };

  return (
      <div style={{width: '100%', height: '100vh', display: 'flex', flexDirection: 'column'}}>
        {
            isAuthenticated && <>
              <Stack direction="row" spacing={1} sx={{padding: 1}}>
                <TextField
                  label="Search bookmarks"
                  size="small"
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") handleSearch();
                  }}
                  fullWidth
                />
                <Button variant="contained" onClick={handleSearch}>Search</Button>
                <Button variant="outlined" onClick={handleClearSearch} disabled={!searchText && !appliedSearchText}>
                  Clear
                </Button>
                <Button variant="outlined" onClick={() => refetch()}>Refresh</Button>
              </Stack>
              <EmbeddingControls total={urls.length} eligible={urls.filter((item: Bookmark) => item.summary?.trim()).length} />
              <SimilarBookmarksDrawer
                bookmark={urls.find((item: Bookmark) => item.id === similarId) || null}
                bookmarks={urls}
                onClose={() => setSimilarId(null)}
              />
              <DataGrid
                  rows={rows}
                  columns={columns}
                  getRowHeight={() => 'auto'}
                  filterModel={{
                    items: [],
                    quickFilterValues: appliedSearchText ? [appliedSearchText] : [],
                  }}
                  initialState={{
                    sorting: {
                      sortModel: [{ field: "id", sort: "desc" }],
                    },
                  }}
                  style={{flex: 1}}
              />
            </>
        }

        <Stack 
          direction="row" 
          spacing={1} 
          style={{
            justifyContent: 'center', 
            alignItems: 'center',
            marginTop: isAuthenticated ? 10 : 0, 
            paddingBottom: 10,
            flex: isAuthenticated ? 'none' : 1
          }}
        >
          <LoginButton />
          <LogoutButton />
        </Stack>
        <ImportTextButton />
      </div>
  );
}

const ResummarizeButton = ({url}: {url: string}) => {
  const {resummarize, loading, error} = useBookmarkResummarize();
  const [queued, setQueued] = useState(false);

  const handleResummarize = async () => {
    try {
      await resummarize(url);
      setQueued(true);
    } catch {
      // The error is shown through the tooltip.
    }
  };

  return (
      <Tooltip title={error ?? ""}>
        <span>
          <Button
              variant="outlined"
              size="small"
              color={error ? "error" : "primary"}
              disabled={loading || queued}
              onClick={handleResummarize}
          >
            {error ? "Failed" : loading ? "Queuing..." : queued ? "Queued" : "Resummarize"}
          </Button>
        </span>
      </Tooltip>
  );
};

const ImportTextButton = () => {
  const {postData, loading, error} = useBookmarksUpload();
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  return (
      <CJDialog title={'Upload Bookmarks'} buttonTitle={''} useFab={true}>
        <ImportTextWithHandling 
          postData={postData}
          loading={loading}
          error={error}
          successMessage={successMessage}
          setSuccessMessage={setSuccessMessage}
        />
      </CJDialog>
  );
};

const ImportTextWithHandling = ({postData, loading, error, successMessage, setSuccessMessage, onClose}: {
  postData: (urls: string[]) => Promise<any>,
  loading: boolean,
  error: string | null,
  successMessage: string | null,
  setSuccessMessage: (msg: string | null) => void,
  onClose?: () => void
}) => {
  const handleImport = async (text: string) => {
    try {
      setSuccessMessage(null);
      await postData(text.split('\n'));
      setSuccessMessage('Bookmarks uploaded successfully!');
      if (onClose) {
        setTimeout(() => {
          onClose();
          setSuccessMessage(null);
        }, 1000); // Close after 1 second to show success message
      }
    } catch (err) {
      // Error is already handled by the hook
    }
  };

  return (
    <>
      <ImportText onImport={handleImport} onClose={onClose} />
      {loading && <div style={{marginTop: 10, color: 'blue'}}>Uploading...</div>}
      {error && <div style={{marginTop: 10, color: 'red'}}>Error: {error}</div>}
      {successMessage && <div style={{marginTop: 10, color: 'green'}}>{successMessage}</div>}
    </>
  );
};

export default App;
