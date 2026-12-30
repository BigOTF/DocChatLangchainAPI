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
