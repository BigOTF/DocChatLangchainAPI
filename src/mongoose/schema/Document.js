import { Schema, model } from "mongoose"

const documentSchema = new Schema({
    expiresAt: { type: Date, expires: 0 },
    userId: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },
    filename: { type: String, required: true, trim: true },
    mimetype: { type: String, required: true },
    status: { type: String, default: "ready" },
    upload: { type: Buffer, select: false },
    embedded: Number,
    retryAt: Date,
    attempts: Number,
    issue: String,
    chunkCount: { type: Number, default: 0 }
}, { timestamps: true })

export const DocumentModel = model("Document", documentSchema)