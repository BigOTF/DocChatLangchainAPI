import { marked } from "./marked.js"
import DOMPurify from "./purify.js"

const $ = selector => document.querySelector(selector)
const main = $("main"), input = $("textarea"), log = $("#log"), file = $("#file")
const status = $("#status"), welcome = $("#welcome"), ideas = $("#ideas")
let documentId, conversationId, busy = false

function lock(value) {
    busy = value
    for (const button of document.querySelectorAll("button")) button.disabled = value
    input.disabled = busy || !documentId
    $("#send").disabled = input.disabled || !input.value.trim()
}

async function api(path, options) {
    const response = await fetch("/api/" + path, options)
    const data = await response.json().catch(() => null)
    if (!response.ok || !data) throw Error(data?.msg || "Request failed. Check cookies and try again.")
    return data
}

function reset() {
    log.replaceChildren()
    log.hidden = true
    welcome.hidden = false
    conversationId = undefined
    status.textContent = input.value = ""
    input.style.height = ""
    ideas.hidden = !documentId
    $("#reset").hidden = true
    lock(false)
    input.focus()
}

$("#reset").onclick = reset
for (const id of ["#pick", "#attach", "#change"]) $(id).onclick = () => file.click()
file.onchange = async () => {
    const selected = file.files[0]
    if (!selected || busy) return
    file.value = ""
    if (selected.size > 10485760) {
        status.textContent = "Choose a file under 10 MB."
        return
    }
    lock(true)
    status.textContent = "Uploading " + selected.name + "..."
    try {
        const body = new FormData()
        body.append("file", selected)
        const doc = await api("documents", { method: "POST", body })
        status.textContent = "Reading " + selected.name + "..."
        for (let i = 0; i < 150; i++) {
            await new Promise(resolve => setTimeout(resolve, 2000))
            const info = await api("documents/" + doc._id)
            if (info.status === "failed") throw Error(info.issue)
            if (!["ready", "indexing"].includes(info.status)) continue
            documentId = doc._id
            $(".file").hidden = false
            $(".file span").textContent = selected.name
            input.placeholder = "Ask about your document..."
            $("#pick").hidden = $("#welcome small").hidden = true
            $("h1").textContent = "What would you like to know?"
            $("#welcome p").textContent = "Ask a question below or try a suggestion."
            reset()
            return
        }
        throw Error("Processing is taking too long. Try a smaller file.")
    } catch (error) {
        status.textContent = error.message
    } finally { lock(false) }
}

function append(tag, name, text) {
    const el = document.createElement(tag)
    el.className = name
    el.textContent = text
    log.append(el)
    return el
}

function answer(data) {
    const by = append("div", "by", "DocChat")
    by.prepend($(".logo").cloneNode(true))
    const article = append("article", "", "")
    const html = marked.parse(data.answer.replace(/\[(\d+)\]/g, (label, id) =>
        data.sources[id - 1] ? "<sup>" + label + "</sup>" : label))
    article.append(DOMPurify.sanitize(html, {
        RETURN_DOM_FRAGMENT: true, ALLOWED_ATTR: [],
        ALLOWED_TAGS: ["p","strong","em","ol","ul","li","h1","h2","h3","h4","br","pre","code","blockquote","sup","del"]
    }))
    data.sources.forEach((source, index) => {
        const ref = document.createElement("span")
        ref.className = "source"
        ref.textContent = "[" + (index + 1) + "] " + source.filename + (source.page ? " \u00b7 p. " + source.page : "")
        article.append(ref)
    })
    main.scrollTop = by.offsetTop - main.offsetTop - 80
}

input.oninput = () => {
    input.style.height = "auto"
    input.style.height = input.scrollHeight + "px"
    $("#send").disabled = busy || !input.value.trim()
}
input.onkeydown = event => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault()
        $("form").requestSubmit()
    }
}
for (const button of ideas.children) button.onclick = () => {
    input.value = button.textContent
    $("form").requestSubmit()
}
$("form").onsubmit = async event => {
    event.preventDefault()
    const question = input.value.trim()
    if (!question || busy || !documentId) return
    lock(true)
    welcome.hidden = true
    log.hidden = $("#reset").hidden = false
    const bubble = append("div", "user", question)
    input.value = ""
    input.style.height = ""
    status.textContent = "Searching your document..."
    main.scrollTop = main.scrollHeight
    try {
        const data = await api("chat", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ question, conversationId, documentIds: [documentId] })
        })
        conversationId = data.conversationId
        status.textContent = ""
        answer(data)
    } catch (error) {
        bubble.remove()
        if (!log.children.length) reset()
        input.value = question
        status.textContent = error.message
    } finally {
        lock(false)
        input.focus()
    }
}
