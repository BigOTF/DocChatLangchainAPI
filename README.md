# DOC_CHAT API

Upload a PDF, TXT or DOCX file and ask questions about its contents. Each account has its own documents and conversation history. The API returns answers with references to the underlying text.

[API base URL (JSON)](https://docchatlangchainapi.onrender.com/) | [Retrieval logic](src/libs/retrieve.js)

## Try a document

Use an HTTP client that retains cookies between requests. For a first test, create a text file containing “The workshop starts at 10:30 in the Palm Room.”

1. Register and log in with the same JSON fields, `username` and `password`. Keep the session cookie.
2. Upload the text file as multipart form data using the field `file`.
3. Send the following JSON to `POST /api/chat`.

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
| GET | /api/documents | List your files |
| POST | /api/chat | Ask a question |
| DELETE | /api/documents/:id | Delete a document and its indexed text |
| POST | /api/auth/logout | End the session |

## How retrieval works

Express handles requests and sessions. The backend splits documents into passages, generates embeddings and stores them in MongoDB Atlas. Vector search limits results to the signed-in user and any selected files. LangChain passes the relevant passages and conversation context to the model.
