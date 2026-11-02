import { Router } from "express"
import mongoose from "mongoose"
import { body, validationResult, matchedData } from "express-validator"
import { requireAuth } from "../middleware/requireAuth.js"
import { Conversation } from "../mongoose/schema/Conversation.js"
import { retrieve } from "../libs/retrieve.js"
import { generateAnswer } from "../libs/chat.js"

const router = Router()
const MAX_TURNS = 3

router.post("/api/chat",
    requireAuth,
    body("question")
        .isString().withMessage("Question must be a string")
        .trim()
        .notEmpty().withMessage("question is required"),
    body("conversationId")
        .optional()
        .isString().withMessage("conversationId must be a string"),
    body("documentIds")
        .optional()
        .isArray().withMessage("documentIds must be an array"),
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
                convo = await Conversation.findOne({ _id: conversationId, userId: req.user._id })
                if (!convo)
                    return res.status(404).send({ msg: "Conversation not found" })
            } else {
                convo = await Conversation.create({ userId: req.user._id })
            }

            const docs = await retrieve({
                question,
                userId: req.user._id,
                documentIds
            })
            const context = docs.map(d => d.pageContent).join("\n\n")

            const chatHistory = convo.messages
                .slice(-MAX_TURNS * 2)
                .map(m => [m.role === "user" ? "human" : "ai", m.content])

            const answer = await generateAnswer({ question, context, chatHistory })

            convo.messages.push(
                { role: "user", content: question },
                { role: "assistant", content: answer }
            )
            await convo.save()

            return res.status(200).send({
                conversationId: convo._id,
                answer,
                sources: docs.map(d => ({
                    filename: d.metadata.filename,
                    page: d.metadata.page
                }))
            })
        } catch (err) {
            console.error(err)
            return res.status(500).send({ msg: "Something went wrong" })
        }
    }
)

export default router