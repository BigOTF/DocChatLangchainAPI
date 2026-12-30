# DOC_CHAT API

Upload a PDF, TXT or DOCX file and ask questions about its contents. Each account has its own documents and conversation history. The API returns answers with references to the underlying text.

[API base URL (JSON)](https://docchatlangchainapi.onrender.com/) | [Retrieval logic](src/libs/retrieve.js)

## Try a document

Use an HTTP client that retains cookies between requests. For a first test, create a text file containing “The workshop starts at 10:30 in the Palm Room.”

1. Open /demo or use an HTTP client with cookies enabled. No account is needed. Guest documents and conversations expire after 24 hours. Clearing cookies or signing in starts a separate workspace.
2. Upload the text file as multipart form data using the field `file`.
3. Poll GET /api/documents/:id until the status is indexing or ready.
4. Send the following JSON to `POST /api/chat`.

```json
{"question": "Where does the workshop take place?"}
```

For a follow-up, include the returned `conversationId` with your next question. To search specific files, pass their IDs in the `documentIds` array.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| POST | /api/auth/register | Create an account |
| POST | /api/auth/login | Start a session |
| GET | /api/auth/me | Check the current user |
| POST | /api/documents | Upload a file |
| GET | /api/documents/:id | Check status, embedded count and retry time |
| GET | /api/documents | List your files |
| POST | /api/chat | Ask a question |
| DELETE | /api/documents/:id | Delete a document and its indexed text |
| POST | /api/auth/logout | End the session |

## How retrieval works

Express handles requests and sessions. The backend splits documents into passages, generates embeddings and stores them in MongoDB Atlas. Vector search limits results to the signed-in user and any selected files. LangChain passes the relevant passages and conversation context to the model.

## Retrieval and upload settings

Questions accept 1 to 4,000 characters. Omit documentIds to search all your files or send 1 to 100 MongoDB IDs on each request. Follow-ups use the last three turns to rewrite the search question. Citation [1] refers to the first entry in sources. Pages are null for unpaginated files.

MIN_VECTOR_SCORE optionally filters Atlas scores from 0 to 1. The default of 0 keeps all six potential matches. Tune it using known questions for your index. Keyword matches are ranked independently. A MongoDB text index and Atlas vector index feed reciprocal rank fusion. Keep the existing vector_index with userId and documentId filter fields.

## Background uploads

POST /api/documents returns 202 and _id. Poll GET /api/documents/:id for queued, extracting, indexing, ready or failed. Indexing files support keyword search. Check embedded against chunkCount, issue and retryAt. Empty files now transition to failed. English OCR runs locally on PDF pages without text. The original upload is temporarily stored in MongoDB until extraction finishes.

Run one web instance. Embedding batches contain five chunks and EMBED_BATCH_DELAY_MS defaults to 15000. A quota error pauses batches for at least a minute with exponential backoff up to an hour. Completed chunks are reused on retry. Sleeping web instances resume work on wake. Chat uses Groq and embeddings use GOOGLE_API_KEY. Each account or guest IP can upload five files and submit ten questions per minute per process.

Run npm test offline. For the optional real-service test set RAG_TEST_URL to a running API base URL without a trailing slash. The test uses a new guest session. The test uploads a temporary file, creates a conversation and deletes the file. It consumes provider quota.
