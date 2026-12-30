import test from "node:test"
import assert from "node:assert/strict"
import express from "express"
import session from "express-session"
import documents from "./src/routes/documents.js"
import { DocumentModel } from "./src/mongoose/schema/Document.js"

test("guest upload accepts a question and isolates documents across sessions", async t => {
    process.env.GROQ_API_KEY ||= "offline"
    const { default: chat } = await import("./src/routes/chat.js")
    const { Conversation } = await import("./src/mongoose/schema/Conversation.js")
    const app = express()
    app.use(express.json(), session({ secret: "test", resave: false, saveUninitialized: false }), documents, chat)
    const server = app.listen(0, "127.0.0.1")
    t.after(() => server.close())
    await new Promise(resolve => server.once("listening", resolve))
    const base = "http://127.0.0.1:" + server.address().port + "/api/"
    let stored
    t.mock.method(DocumentModel, "create", fields => stored = new DocumentModel(fields))
    t.mock.method(DocumentModel, "findOne", filter => String(stored.userId) === filter.userId ? stored : null)
    const body = new FormData()
    body.append("file", new Blob(["test"], { type: "text/plain" }), "test.txt")
    const response = await fetch(base + "documents", { method: "POST", body })
    assert.equal(response.status, 202)
    assert.ok(stored.expiresAt > new Date())
    const cookie = response.headers.get("set-cookie").split(";")[0]
    const path = base + "documents/" + stored._id
    assert.equal((await fetch(path, { headers: { cookie } })).status, 200)
    assert.equal((await fetch(path)).status, 404)
    assert.equal((await fetch(path, { method: "DELETE" })).status, 404)
    t.mock.method(DocumentModel, "find", () => ({ select: () => ({ lean: () => [] }) }))
    t.mock.method(Conversation.prototype, "save", async function () {
        assert.ok(this.userId.equals(stored.userId))
        assert.equal(+this.expiresAt, +stored.expiresAt)
    })
    const answer = await fetch(base + "chat", { method: "POST",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify({ question: "Where?", documentIds: [stored._id] }) })
    assert.equal(answer.status, 200)
})

test("a signed-in account keeps its permanent identity", async () => {
    const { visitor } = await import("./src/middleware/visitor.js")
    const req = { user: { _id: "account" }, session: { guest: { id: "guest" } } }
    visitor(req, { set() {} }, () => {})
    assert.equal(req.ownerId, "account")
    assert.equal(req.guestExpiry, undefined)
})
