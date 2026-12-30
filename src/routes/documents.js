import { Router } from "express"
import multer from "multer"
import { requireAuth } from "../middleware/requireAuth.js"
import { DocumentModel } from "../mongoose/schema/Document.js"
import { perUser } from "../middleware/limits.js"
import mongoose from "mongoose"
import { getCollection } from "../libs/vectorStore.js"

const router = Router()

const ALLOWED = [
    "application/pdf",
    "text/plain",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"  
]

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },    
    fileFilter: (req, file, cb) => {
        if (!ALLOWED.includes(file.mimetype))
            return cb(new Error("Unsupported file type"))
        cb(null, true)
    }
})

const handleUpload = (req, res, next) => {
    upload.single("file")(req, res, (err) => {
        if (err) return res.status(400).send({ msg: err.message })
        next()
    })
}


router.post("/api/documents", requireAuth, perUser(5), handleUpload, async (req, res) => {
    if (!req.file)
        return res.status(400).send({ msg: "No file uploaded" })

    const doc = await DocumentModel.create({
        userId: req.user._id, filename: req.file.originalname, mimetype: req.file.mimetype,
        status: "queued", retryAt: new Date(), upload: req.file.buffer
    })
    res.status(202).send({ _id: doc._id, status: doc.status, filename: doc.filename })
})

router.get("/api/documents/:id", requireAuth, async (req, res) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(400)
    const doc = await DocumentModel.findOne({ _id: req.params.id, userId: req.user._id })
    if (!doc) return res.sendStatus(404)
    res.json(doc)
})

router.get("/api/documents", requireAuth, async (req, res) => {
    const docs = await DocumentModel.find({ userId: req.user._id }).sort({ createdAt: -1 })
    return res.status(200).send(docs)
})

router.delete("/api/documents/:id", requireAuth, async (req, res) => {
    const { id } = req.params
    if (!mongoose.isValidObjectId(id))
        return res.status(400).send({ msg: "Invalid id" })

    const doc = await DocumentModel.findOne({ _id: id, userId: req.user._id })
    if (!doc)
        return res.status(404).send({ msg: "Document not found" })

    if (doc.status === "extracting") return res.status(409).json({ msg: "Extraction in progress" })
    const deleted = await DocumentModel.deleteOne({ _id: doc._id, status: { $ne: "extracting" } })
    if (!deleted.deletedCount) return res.sendStatus(409)
    await getCollection().deleteMany({ documentId: String(doc._id) })

    return res.status(200).send({ msg: "Document deleted" })
})

export default router