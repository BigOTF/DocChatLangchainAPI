import { Schema, model } from "mongoose"

const MessageSchema = new Schema({
    role: { 
        type: String, 
        enum: ["user", "assistant"], 
        required: true 
    },
    content: { 
        type: String, 
        required: true 
    }
}, { _id: false })

const ConversationSchema = new Schema({
    expiresAt: { type: Date, expires: 0 },
    userId: { 
        type: Schema.Types.ObjectId, 
        ref: "User", 
        required: true, 
        index: true 
    },
    messages: [MessageSchema]
}, { timestamps: true })

export const Conversation = model("Conversation", ConversationSchema)