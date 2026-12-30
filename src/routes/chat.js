import { perUser } from "../middleware/limits.js"
import { Router } from "express"
import mongoose from "mongoose"
import { body, validationResult, matchedData } from "express-validator"
import { visitor } from "../middleware/visitor.js"
import { Conversation } from "../mongoose/schema/Conversation.js"
import { formatEvidence, cleanCitations } from "../libs/evidence.js"
import { retrieve } from "../libs/retrieve.js"
import { generateAnswer, rewriteQuestion } from "../libs/chat.js"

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

            const chatHistory = convo.messages
                .slice(-MAX_TURNS * 2)
                .map(m => [m.role === "user" ? "human" : "ai", m.content])

            const query = chatHistory.length
                ? await rewriteQuestion({ question, chatHistory })
                : question
            const docs = await retrieve({ question: query, userId: req.ownerId, documentIds })
            const { context, sources } = formatEvidence(docs)
            const answer = docs.length
                ? cleanCitations(await generateAnswer({ question: query, context, chatHistory: [] }), sources.length)
                : "I couldn't find an answer in your documents."

            convo.messages.push(
                { role: "user", content: question },
                { role: "assistant", content: answer }
            )
            await convo.save()

            return res.status(200).send({
                conversationId: convo._id,
                answer,
                sources
            })
        } catch (err) {
            if (err.status === 429 || err.response?.status === 429) return res.status(429).json({ msg: "Chat provider quota reached. Please retry later." })
            console.error(err.name)
            return res.status(500).send({ msg: "Something went wrong" })
        }
    }
)

export default router