import { getVectorStore } from "./vectorStore.js"

export async function retrieve({ question, userId, documentIds }) {
    const preFilter = { userId: { $eq: String(userId) } }

    if (documentIds?.length)
        preFilter.documentId = { $in: documentIds.map(String) }

    const retriever = getVectorStore().asRetriever({ k: 6, filter: { preFilter } })
    return retriever.invoke(question)
}