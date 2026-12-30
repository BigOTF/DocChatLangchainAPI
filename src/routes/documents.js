import { Router } from "express"
import multer from "multer"
import fs from "fs/promises"
import { requireAuth } from "../middleware/requireAuth.js"
import { DocumentModel } from "../mongoose/schema/Document.js"
import { ingestFile, EmptyDocumentError } from "../scripts/ingest.js"
import mongoose from "mongoose"
import { getCollection } from "../libs/vectorStore.js"

const router = Router()

const ALLOWED = [
    "application/pdf",
    "text/plain",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"  
]

const upload = multer({
    dest: "uploads/",                        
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


router.post("/api/documents", requireAuth, handleUpload, async (req, res) => {
    if (!req.file)
        return res.status(400).send({ msg: "No file uploaded" })

    let doc
    try {
        doc = await DocumentModel.create({
            userId: req.user._id,
            filename: req.file.originalname,
            mimetype: req.file.mimetype
        })

        const chunkCount = await ingestFile({
            filePath: req.file.path,
            mimetype: req.file.mimetype,
            filename: req.file.originalname,
            userId: req.user._id,
            documentId: doc._id
        })

        doc.chunkCount = chunkCount
        await doc.save()

        return res.status(201).send(doc)
    } catch (err) {
        console.error(err)
        if (doc) {
            await Promise.all([
                getCollection().deleteMany({ documentId: String(doc._id) }),
                DocumentModel.deleteOne({ _id: doc._id })
            ])
        }
        if (err instanceof EmptyDocumentError) return res.status(422).send({ msg: err.message })
        return res.status(500).send({ msg: "Failed to process file" })
    } finally {
        await fs.unlink(req.file.path).catch(() => {}) 
    }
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

    await getCollection().deleteMany({ documentId: String(doc._id) })
    await doc.deleteOne()

    return res.status(200).send({ msg: "Document deleted" })
})

export default router