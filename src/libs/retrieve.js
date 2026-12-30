import { getVectorStore } from "./vectorStore.js"

export async function retrieve({ question, userId, documentIds }) {
    const preFilter = { userId: { $eq: String(userId) } }

    if (documentIds?.length)
        preFilter.documentId = { $in: documentIds.map(String) }

    const threshold = Number(process.env.MIN_VECTOR_SCORE ?? 0)
    if (!(threshold >= 0 && threshold <= 1)) throw new Error("Invalid MIN_VECTOR_SCORE")
    const matches = await getVectorStore().similaritySearchWithScore(question, 6, { preFilter })
    return matches.filter(([, score]) => score >= threshold).map(([doc]) => doc)
}
