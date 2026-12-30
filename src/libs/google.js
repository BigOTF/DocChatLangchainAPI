const model = "models/gemini-embedding-001"
let cooldown = 0

export async function embed(texts) {
    if (Date.now() < cooldown) throw Object.assign(new Error("Quota cooldown"), { retryAt: new Date(cooldown) })
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/" + model + ":batchEmbedContents", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GOOGLE_API_KEY },
        body: JSON.stringify({ requests: texts.map(text => ({ model, content: { parts: [{ text }] } })) }),
        signal: AbortSignal.timeout(30000)
    })
    const data = await response.json()
    if (response.status === 429) {
        const delay = data.error?.details?.find(d => d.retryDelay)?.retryDelay
        const seconds = Number(response.headers.get("retry-after")) || parseFloat(delay) || 60
        cooldown = Date.now() + Math.max(60, seconds) * 1000
        throw Object.assign(new Error("Gemini quota exceeded"), { retryAt: new Date(cooldown) })
    }
    if (!response.ok) throw new Error("Gemini embedding HTTP " + response.status)
    const vectors = data.embeddings.map(e => e.values)
    if (vectors.length !== texts.length || vectors.some(v => !v?.length)) throw new Error("Incomplete vectors")
    return vectors
}
