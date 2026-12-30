# DocChat

[Open the live chatbot](https://docchatlangchainapi.onrender.com/demo) | [API base URL](https://docchatlangchainapi.onrender.com/api/documents)

Upload a document, ask a question and watch the answer stream into the chat. DocChat searches the document for supporting passages and shows the pages the assistant cites. No signup required.

## Try it in a browser

1. Open the [demo](https://docchatlangchainapi.onrender.com/demo). The free Render service may take a moment to wake up.
2. Choose a PDF, DOCX or plain text file up to 10 MB. For a quick example, save `The coral workshop takes place in Palm Room 732.` as `workshop.txt`.
3. Ask **Where is the coral workshop?** Then ask **What is its room number?** to test conversational context.
4. Use **New chat** to clear the current thread and keep the file, or **Change file** to switch documents. Enter sends a question. Shift+Enter inserts a line break.

The demo uses a session cookie. Guest files, passages and conversations expire 24 hours after the guest session begins. MongoDB removes expired records asynchronously. Clearing cookies loses access. Starting a new chat does not delete the old one. Google processes text for embeddings and Groq processes questions and retrieved excerpts. Use non-sensitive documents and verify important answers against the source.

## API quick start

Use the same cookie jar throughout. These examples use Bash and curl. For local development change BASE to `http://localhost:3000`.

```bash
BASE=https://docchatlangchainapi.onrender.com
printf 'The coral workshop takes place in Palm Room 732.' > workshop.txt
curl -c cookies.txt -F 'file=@workshop.txt;type=text/plain' "$BASE/api/documents"
```

The upload returns HTTP 202. Copy the returned `_id` and check progress until the status is `indexing` or `ready`.

```bash
ID=REPLACE_WITH_DOCUMENT_ID
curl -b cookies.txt "$BASE/api/documents/$ID"
curl -b cookies.txt -H 'Content-Type: application/json' \
  -d "{\"question\":\"Where is the coral workshop?\",\"documentIds\":[\"$ID\"]}" \
  "$BASE/api/chat"
```

Example response

```json
{
  "conversationId": "67c1a8f61367e02a87311a34",
  "answer": "The workshop is in Palm Room 732. [1]",
  "sources": [
    {"documentId":"67c1a8f61367e02a87311a33","filename":"workshop.txt","page":null}
  ]
}
```

`[1]` refers to the first entry in `sources`. The API lists retrieved sources, including passages the model may not cite. The website displays cited pages or filenames below each answer. Plain text and DOCX have no page number.

### Streaming and follow-ups

```bash
THREAD=REPLACE_WITH_CONVERSATION_ID
curl -N -b cookies.txt -H 'Content-Type: application/json' \
  -d "{\"question\":\"What is its room number?\",\"conversationId\":\"$THREAD\",\"documentIds\":[\"$ID\"]}" \
  "$BASE/api/chat?stream=true"
```

The response uses newline-delimited JSON (`application/x-ndjson`). Buffer incomplete lines across network reads. Show a typing indicator on `searching`, append each `delta.text` and replace the draft with the final `done.answer`. The final event also contains `conversationId` and `sources`. An `error` event carries a `msg` if generation fails after streaming begins. A connection that closes without `done` has no confirmed answer.

Questions accept 1 to 4,000 characters. Send 1 to 100 document IDs on **each** turn to scope search. Omitting them searches all accessible documents. Reuse the conversation ID for follow-ups. Keep cookies private and out of version control.

| Method | Route | Purpose |
| --- | --- | --- |
| POST | /api/documents | Queue one multipart file under field `file` |
| GET | /api/documents | List files in the current workspace |
| GET | /api/documents/:id | Check status, embedded count, chunkCount, issue and retryAt |
| DELETE | /api/documents/:id | Delete a file and its passages. Retry after extraction if HTTP 409 |
| POST | /api/chat | Request JSON or append `?stream=true` |
| POST | /api/auth/register | Optional account creation with JSON username and password |
| POST | /api/auth/login | Start an account session separate from the guest workspace |
| GET | /api/auth/me | Check the signed-in account |
| POST | /api/auth/logout | End an account session |

Uploads are limited to five per minute and questions to ten per minute per guest IP or account per server process. HTTP 400 indicates invalid input, 404 an inaccessible resource and 429 a rate limit.

## Name spelling

For selections of up to 120 passages, DocChat checks for one-letter name typos before search. For example, asking about Olamude can match Olamide. Names must have at least five letters and the same first letter. Exact matches win. When several names match, repeat the question with the intended spelling.

## How retrieval works

Express queues uploads in MongoDB. A worker extracts text, runs local English OCR on PDF pages with no text, and splits content into 2,000-character passages with 200 characters of overlap. Files move from queued to extracting to indexing to ready. Check `issue` if extraction fails.

Keyword search works during indexing. Gemini embeds five passages at a time. When quota runs out the worker backs off and resumes missing embeddings. Atlas vector and keyword results are combined using reciprocal rank fusion. LangChain sends up to six passages to Groq. The last three turns help resolve follow-ups.

## Run locally

Use Node.js 24, npm, MongoDB Atlas, a [Google API key](https://aistudio.google.com/apikey) and a [Groq API key](https://console.groq.com/keys).

```bash
git clone https://github.com/BigOTF/DocChatLangchainAPI.git
cd DocChatLangchainAPI
npm ci
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Create a local `.env` with the generated secret. Never commit credentials.

```dotenv
MONGODB_URL=mongodb+srv://USER:PASSWORD@CLUSTER/docchat
SESSION_SECRET=REPLACE_WITH_RANDOM_SECRET
GOOGLE_API_KEY=REPLACE_ME
GROQ_API_KEY=REPLACE_ME
NODE_ENV=development
PORT=3000
EMBED_BATCH_DELAY_MS=15000
MIN_VECTOR_SCORE=0
```

Allow the server IP in Atlas and grant the database user permission to write and create indexes. Create an Atlas Vector Search index named `vector_index` on `chunks` for the default 3,072-dimensional Gemini embeddings.

```json
{"fields":[
  {"type":"vector","path":"embedding","numDimensions":3072,"similarity":"cosine"},
  {"type":"filter","path":"userId"},
  {"type":"filter","path":"documentId"}
]}
```

Run `npm run dev` and open [localhost:3000/demo](http://localhost:3000/demo). Use `npm start` in production. Render tracks the main branch. Configure the same secrets in Render, set NODE_ENV to production, allow Render outbound IP ranges in Atlas and use one web instance. Background indexing pauses while the instance sleeps.

## Tests

`npm test` runs offline tests. To include a real guest upload, cited answer, streamed follow-up and file cleanup, start the API first and run in PowerShell:

```powershell
$env:RAG_TEST_URL="http://localhost:3000"
npm test
```

The live test uses provider quota and creates a temporary guest conversation. It deletes its test file afterward.
