import { DocumentModel as Docs } from "../mongoose/schema/Document.js"
import { getCollection } from "../libs/vectorStore.js"
import { ingestFile, EmptyDocumentError } from "./ingest.js"
import { embed } from "../libs/google.js"

let nextBatch = 0
export async function processJob() {
    const chunks = getCollection()
    const now = new Date()
    const eligible = [{ status: "queued", retryAt: { $lte: now } }, { status: "extracting", retryAt: { $lte: now } }]
    if (Date.now() >= nextBatch) eligible.push({ status: "indexing", retryAt: { $lte: now } })
    const job = await Docs.findOneAndUpdate({ $or: eligible },
        { $set: { retryAt: new Date(Date.now() + 600000) } },
        { sort: { retryAt: 1 }, returnDocument: "after" }).select("+upload")
    if (!job) return
    const documentId = String(job._id)
    const update = fields => Docs.updateOne({ _id: job._id }, { $set: fields, $unset: { upload: 1 } })
    if (job.status !== "indexing") {
        const claim = await Docs.updateOne({ _id: job._id, retryAt: job.retryAt }, { status: "extracting" })
        if (!claim.matchedCount) return
        try {
            const rows = await ingestFile({ ...job.toObject(), upload: job.upload, documentId })
            await chunks.deleteMany({ documentId })
            if (job.expiresAt) for (const row of rows) row.expiresAt = job.expiresAt
            await chunks.insertMany(rows)
            await update({ status: "indexing", chunkCount: rows.length, embedded: 0, retryAt: now })
        } catch (err) {
            await chunks.deleteMany({ documentId })
            await update({ status: "failed", retryAt: null,
                issue: err instanceof EmptyDocumentError ? "No readable text found" : "Document extraction failed" })
        }
        return
    }

    const batch = await chunks.find({ documentId, embedding: { $exists: false } }).limit(5).toArray()
    try {
        if (batch.length) {
            const vectors = await embed(batch.map(row => row.text))
            await chunks.bulkWrite(batch.map(({ _id }, i) => ({
                updateOne: { filter: { _id }, update: { $set: { embedding: vectors[i] } } }
            })))
        }
        const embedded = await chunks.countDocuments({ documentId, embedding: { $exists: true } })
        await update({ embedded, attempts: 0, issue: null, status: embedded >= job.chunkCount ? "ready" : "indexing",
            retryAt: embedded >= job.chunkCount ? null : new Date() })
    } catch (err) {
        const attempts = (job.attempts || 0) + 1
        const delay = Math.min(3600000, 60000 * 2 ** Math.min(attempts - 1, 6))
        nextBatch = Math.max(Date.now() + delay, Number(err.retryAt || 0))
        await update({ attempts, retryAt: new Date(nextBatch),
            issue: err.retryAt ? "Gemini quota reached. Keyword search available." : "Embedding unavailable. Keyword search available." })
        return
    }
    nextBatch = Date.now() + Number(process.env.EMBED_BATCH_DELAY_MS || 15000)
}

export async function startJobs() {
    await getCollection().createIndex({ userId: 1, text: "text" }, { default_language: "none" })
        .catch(err => console.error("Keyword index unavailable", err.code))
    await getCollection().createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    await getCollection().createIndex({ documentId: 1 })
    async function tick() {
        try { await processJob() }
        catch (err) { console.error("Document job error", err.name) }
        setTimeout(tick, 2000).unref()
    }
    tick()
}
