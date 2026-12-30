export function formatEvidence(docs) {
    const sources = []
    const ids = new Map()
    const context = docs.map(({ metadata, pageContent }) => {
        const { documentId, filename } = metadata
        const page = metadata.page ?? metadata.loc?.pageNumber ?? null
        const key = JSON.stringify([documentId, filename, page])
        if (!ids.has(key)) ids.set(key, sources.push({ documentId, filename, page }))
        return "[" + ids.get(key) + "] " + pageContent
    }).join("\n\n")
    return { sources, context }
}
