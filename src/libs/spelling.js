// One insertion, deletion, substitution or adjacent transposition.
function near(a, b) {
    if (a.length > b.length) return near(b, a)
    if (b.length - a.length > 1) return false
    let i = 0
    while (i < a.length && a[i] === b[i]) i++
    if (a.length !== b.length) return a.slice(i) === b.slice(i + 1)
    return a.slice(i + 1) === b.slice(i + 1) ||
        (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
}

const words = /[\p{L}\p{N}_]+/gu
const common = new Set("about after before could describe explain first their there these where which would years experience skills summary document please provide company".split(" "))

export function resolveNames(question, rows) {
    const vocabulary = new Map()
    for (const { text } of rows) {
        for (const word of text.match(words) ?? []) {
            const key = word.toLowerCase()
            if (!vocabulary.has(key) || /^\p{Lu}/u.test(word)) vocabulary.set(key, word)
        }
    }
    const changes = []
    let clarification
    let budget = 8
    const query = question.replace(words, (word, offset) => {
        const key = word.toLowerCase()
        if (!/^\p{L}{5,32}$/u.test(word) || vocabulary.has(key) || common.has(key) || budget-- <= 0) return word
        const matches = []
        for (const [candidate, original] of vocabulary) {
            if (candidate[0] !== key[0] || !/^\p{L}+$/u.test(original)) continue
            const nameContext = /\b(?:who is|tell me about|named)\s+$/i.test(question.slice(0, offset))
            if (!nameContext && !/^\p{Lu}/u.test(original)) continue
            if (near(key, candidate)) matches.push(original)
            if (matches.length === 3) break
        }
        if (matches.length > 1) {
            clarification = "Did you mean " + matches.join(" or ") + "? Please repeat your question with the intended spelling."
        }
        if (matches.length !== 1) return word
        changes.push([word, matches[0]])
        return matches[0]
    })
    return { query, changes, clarification }
}
