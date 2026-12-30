import { perUser } from "../middleware/limits.js"
import { Router } from "express"
import mongoose from "mongoose"
import { body, validationResult, matchedData } from "express-validator"
import { visitor } from "../middleware/visitor.js"
import { Conversation } from "../mongoose/schema/Conversation.js"
import { formatEvidence, cleanCitations } from "../libs/evidence.js"
import { retrieve } from "../libs/retrieve.js"
import { generateAnswer, rewriteQuestion, streamAnswer } from "../libs/chat.js"

const router = Router()
const MAX_TURNS = 3

router.post("/api/chat",
    visitor, perUser(10),
    body("question")
        .isString().withMessage("Question must be a string")
        .trim()
        .isLength({ min: 1, max: 4000 }).withMessage("question must contain 1 to 4000 characters"),
    body("conversationId")
        .optional()
        .isString().withMessage("conversationId must be a string"),
    body("documentIds")
        .optional()
        .isArray({ min: 1, max: 100 }).withMessage("Select 1 to 100 documents"),
    body("documentIds.*").isMongoId(),
    async (req, res) => {
        const errors = validationResult(req)
        if (!errors.isEmpty())
            return res.status(400).send({ errors: errors.array() })

        const { question, conversationId, documentIds } = matchedData(req)

        const streaming = req.query.stream === "true"
        const send = event => res.write(JSON.stringify(event) + "\n")
        const controller = new AbortController()
        const beginStream = () => {
            res.set({ "Content-Type": "application/x-ndjson", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" })
            res.on("close", () => controller.abort())
            send({ type: "searching" })
        }
        try {
            let convo
            if (conversationId) {
                if (!mongoose.isValidObjectId(conversationId))
                    return res.status(400).send({ msg: "Invalid conversationId" })
                convo = await Conversation.findOne({ _id: conversationId, userId: req.ownerId })
                if (!convo)
                    return res.status(404).send({ msg: "Conversation not found" })
            } else {
                convo = new Conversation({ userId: req.ownerId, expiresAt: req.guestExpiry })
            }

            if (streaming) beginStream()
            const chatHistory = convo.messages
                .slice(-MAX_TURNS * 2)
                .map(m => [m.role === "user" ? "human" : "ai", m.content])

            const query = chatHistory.length
                ? await rewriteQuestion({ question, chatHistory })
                : question
            const docs = await retrieve({ question: query, userId: req.ownerId, documentIds })
            const { context, sources } = formatEvidence(docs)
            const input = { question: query, context, chatHistory: [] }
            let answer = "I couldn't find an answer in your documents."
            if (docs.length && streaming) {
                answer = ""
                for await (const text of await streamAnswer(input, controller.signal)) {
                    if (!text) continue
                    answer += text
                    send({ type: "delta", text })
                }
            } else if (docs.length) {
                answer = await generateAnswer(input)
            }
            answer = cleanCitations(answer, sources.length)
            if (!answer) throw new Error("Empty answer")
            convo.messages.push(
                { role: "user", content: question },
                { role: "assistant", content: answer }
            )
            await convo.save()

            const result = { conversationId: convo._id, answer, sources }
            if (!streaming) return res.json(result)
            send({ type: "done", ...result })
            res.end()
        } catch (err) {
            if (controller.signal.aborted) return
            const limited = err.status === 429 || err.response?.status === 429
            const msg = limited ? "Chat provider quota reached. Please retry later." : "Could not answer. Please try again."
            if (res.headersSent) {
                send({ type: "error", msg })
                return res.end()
            }
            if (limited) return res.status(429).json({ msg })
            console.error(err.name)
            return res.status(500).send({ msg: "Something went wrong" })
        }
    }
)

export default router