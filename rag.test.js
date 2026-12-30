import test from "node:test"
import assert from "node:assert/strict"
import { formatEvidence } from "./src/libs/evidence.js"

test("PDF passages share a reference only within the same file and page", () => {
    const passage = (documentId, pageNumber) => ({
        metadata: { documentId, filename: "a.pdf", loc: { pageNumber } },
        pageContent: "text"
    })
    const { context, sources } = formatEvidence([
        passage("a", 1), passage("a", 1), passage("a", 2), passage("b", 1)
    ])
    assert.deepEqual(sources.map(s => s.page), [1, 2, 1])
    assert.equal(context, "[1] text\n\n[1] text\n\n[2] text\n\n[3] text")
})

test("plain text has no invented page", () => {
    const { sources } = formatEvidence([{ metadata: { filename: "a.txt" }, pageContent: "hi" }])
    assert.equal(sources[0].page, null)
})

test("empty retrieval produces no references", () => {
    assert.deepEqual(formatEvidence([]), { context: "", sources: [] })
})

test("blank text fails before embedding or writing vectors", async t => {
    process.env.GOOGLE_API_KEY ||= "offline"
    const { ingestFile, EmptyDocumentError } = await import("./src/scripts/ingest.js")
    const fs = await import("node:fs/promises")
    const filePath = "blank-" + process.pid + ".txt"
    await fs.writeFile(filePath, "   \n", { flag: "wx" })
    t.after(() => fs.unlink(filePath))
    await assert.rejects(ingestFile({ filePath, mimetype: "text/plain" }), EmptyDocumentError)
})

test("rank fusion promotes shared evidence and removes duplicates", async () => {
    const { rerank } = await import("./src/libs/retrieve.js")
    const doc = _id => ({ metadata: { _id } })
    assert.deepEqual(rerank([[doc(1), doc(2)], [doc(3), doc(2)]]), [doc(2), doc(1), doc(3)])
})

test("Gemini 429 preserves keyword retrieval and blocks repeated requests", async t => {
    const { retrieve } = await import("./src/libs/retrieve.js")
    const { DocumentModel } = await import("./src/mongoose/schema/Document.js")
    const { default: mongoose } = await import("mongoose")
    const request = t.mock.method(globalThis, "fetch", async () =>
        Response.json({ error: { details: [{ retryDelay: "90s" }] } }, { status: 429 }))
    t.mock.method(DocumentModel, "find", filter => {
        assert.equal(filter.userId, "owner")
        return { select: () => ({ lean: async () => [{ _id: "one", status: "ready" }] }) }
    })
    t.mock.method(mongoose.connection, "getClient", () => ({ db: () => ({
        collection: () => ({
            db: { client: { appendMetadata() {} } },
            find(filter) {
                assert.equal(filter.userId, "owner")
                assert.deepEqual(filter.documentId.$in, ["one"])
                assert.match(filter.$text.$search, /workshop/)
                return this
            },
            sort() { return this },
            limit() { return this },
            async toArray() { return [{ _id: 1, text: "Palm Room" }] }
        })
    }) }))
    for (let i = 0; i < 2; i++) {
        const { docs } = await retrieve({ userId: "owner", question: "Where is the workshop?" })
        assert.equal(docs[0].pageContent, "Palm Room")
    }
    assert.equal(request.mock.callCount(), 1)
})

const { RAG_TEST_URL } = process.env
test("live upload to cited answer", { skip: !RAG_TEST_URL }, async t => {
    let cookie = ""
    async function api(path, options = {}) {
        const response = await fetch(RAG_TEST_URL + "/api/" + path, {
            ...options, headers: { cookie, ...options.headers },
            redirect: "error", signal: AbortSignal.timeout(60000)
        })
        cookie = response.headers.get("set-cookie")?.split(";")[0] || cookie
        assert.ok(response.ok, path + " returned " + response.status)
        if (path.includes("stream=true")) {
            const events = (await response.text()).trim().split("\n").map(line => JSON.parse(line))
            assert.equal(events[0].type, "searching")
            assert.equal(events.at(-1).type, "done", events.at(-1).msg)
            assert.ok(events.some(event => event.type === "delta" && event.text))
            return events.at(-1)
        }
        return response.json()
    }
    const form = new FormData()
    form.append("file", new Blob(["Olamide hosts the coral workshop. The coral workshop takes place in Palm Room 732."], { type: "text/plain" }), "workshop.txt")
    const { _id } = await api("documents", { method: "POST", body: form })
    const path = "documents/" + _id
    t.after(() => api(path, { method: "DELETE" }))
    for (let i = 0; i < 60; i++) {
        const { status } = await api(path)
        assert.notEqual(status, "failed")
        if (["ready", "indexing"].includes(status)) break
        await new Promise(resolve => setTimeout(resolve, 2000))
    }
    const result = await api("chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: "Where is the coral workshop hosted by Olamude?", documentIds: [_id] })
    })
    assert.match(result.answer, /Olamide/i)
    assert.match(result.answer, /Palm\s+Room\s+732/i)
    assert.equal(result.sources[0].documentId, _id)
    const follow = await api("chat?stream=true", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: "What is its room number?", conversationId: result.conversationId, documentIds: [_id] })
    })
    assert.match(follow.answer, /732/)
    assert.equal(follow.conversationId, result.conversationId)
})

test("line markers become valid page references only", async () => {
    const { cleanCitations } = await import("./src/libs/evidence.js")
    assert.equal(cleanCitations("Lead \u30101\u3011 .", 1), "Lead [1].")
    assert.equal(cleanCitations("**Lead** \u30101\u2020L1-L9\u3011 \u30101\u2020L31-L38\u3011 \u30102\u2020L11-L13\u3011 .", 1), "**Lead** [1].")
})

test("typos resolve against the selected text without overriding exact or ambiguous names", async () => {
    const { resolveNames } = await import("./src/libs/spelling.js")
    const rows = [{ text: "Olamide is a developer." }]
    for (const word of ["olamude", "Olamde", "Olaimde", "Olamidde"]) {
        assert.equal(resolveNames("who is " + word + "?", rows).query, "who is Olamide?")
    }
    assert.equal(resolveNames("who is olamude?", [{ text: "Olamide Olamude" }]).changes.length, 0)
    assert.match(resolveNames("who is olamude?", [{ text: "Olamide Olamade" }]).clarification, /Olamide or Olamade/)
    assert.deepEqual(resolveNames("who is Daniel?", rows).changes, [])
})
