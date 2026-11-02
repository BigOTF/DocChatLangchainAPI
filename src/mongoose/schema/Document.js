import { Schema, model } from "mongoose"

const documentSchema = new Schema({
    userId: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },
    filename: { type: String, required: true, trim: true },
    mimetype: { type: String, required: true },
    chunkCount: { type: Number, default: 0 }
}, { timestamps: true })

export const DocumentModel = model("Document", documentSchema)