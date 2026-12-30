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


// Some models generate line references even though we only supply passage IDs.
export function cleanCitations(answer, count) {
    return answer.replace(/\s*\u3010(\d+)(?:\s*\u2020[^\u3011]*)?\u3011/g, (_, id) =>
        Number(id) > 0 && Number(id) <= count ? " [" + id + "]" : ""
    ).replace(/(\[\d+\])(?: +\1)+/g, "$1").replace(/(\[\d+\]) +([.,!?])/g, "$1$2").trim()
}
