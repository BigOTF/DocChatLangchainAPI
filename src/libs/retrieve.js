import { resolveNames } from "./spelling.js"
import { getVectorStore, getCollection } from "./vectorStore.js"
import { DocumentModel } from "../mongoose/schema/Document.js"

export function rerank(groups) {
    const results = new Map()
    for (const group of groups) {
        group.forEach((doc, rank) => {
            const key = String(doc.metadata._id)
            const previous = results.get(key)?.score ?? 0
            results.set(key, { doc, score: previous + 1 / (60 + rank + 1) })
        })
    }
    return [...results.values()].sort((a, b) => b.score - a.score).slice(0, 6).map(r => r.doc)
}

export async function retrieve({ question, userId, documentIds }) {
    const filter = { userId, status: { $nin: ["queued", "extracting", "failed"] } }
    if (documentIds) filter._id = { $in: documentIds }
    const docs = await DocumentModel.find(filter).select("_id embedded status chunkCount").lean()
    if (!docs.length) return { docs: [], query: question, changes: [] }
    const scope = { userId: String(userId), documentId: { $in: docs.map(d => String(d._id)) } }
    // Check the full selected text or skip correction so a partial scan cannot hide an exact match.
    const size = docs.reduce((sum, d) => sum + (d.chunkCount ?? 0), 0)
    let spelling = { query: question, changes: [] }
    if (size > 0 && size <= 120) {
        const rows = await getCollection().find(scope, { projection: { text: 1, _id: 0 } }).limit(121).toArray()
        if (rows.length === size) spelling = resolveNames(question, rows)
        if (spelling.clarification) return { docs: [], ...spelling }
        question = spelling.query
    }
    const terms = question.match(/[\p{L}\p{N}]+/gu)?.slice(0, 32).join(" ")
    const keyword = terms ? getCollection().find({ ...scope, $text: { $search: terms } },
        { projection: { embedding: 0, relevance: { $meta: "textScore" } } })
        .sort({ relevance: { $meta: "textScore" } }).limit(15).toArray()
        .then(rows => rows.map(({ text, ...metadata }) => ({ pageContent: text, metadata }))) : Promise.resolve([])
    const threshold = Number(process.env.MIN_VECTOR_SCORE ?? 0)
    if (!(threshold >= 0 && threshold <= 1)) throw new Error("Invalid MIN_VECTOR_SCORE")
    const semantic = docs.some(d => d.status !== "indexing" || d.embedded)
        ? getVectorStore().similaritySearchWithScore(question, 15, { preFilter: scope })
            .then(rows => rows.filter(([, score]) => score >= threshold).map(([doc]) => doc))
        : Promise.resolve([])
    const results = await Promise.allSettled([semantic, keyword])
    if (results.every(r => r.status === "rejected")) throw results[0].reason
    return { docs: rerank(results.map(r => r.value ?? [])), ...spelling }
}
