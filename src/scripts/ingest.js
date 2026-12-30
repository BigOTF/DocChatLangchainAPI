import "dotenv/config"
import fs from "fs/promises"
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf"
import { Document } from "@langchain/core/documents"
import { DocxLoader } from "@langchain/community/document_loaders/fs/docx"
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters"
import { embeddings, getVectorStore } from "../libs/vectorStore.js"

export async function ingestFile({ filePath, mimetype, filename, userId, documentId }) {

    let docs
    
    if (mimetype === "application/pdf") {
        docs = await new PDFLoader(filePath).load()
    } else if (mimetype === "text/plain") {
        const text = await fs.readFile(filePath, "utf-8")
        docs = [new Document({ pageContent: text, metadata: { source: filename } })]
    } else if (mimetype.includes("wordprocessingml")) {
        docs = await new DocxLoader(filePath).load()
    } else {
        throw new Error(`Unsupported file type: ${mimetype}`)
    }

    const textSplitter = new RecursiveCharacterTextSplitter({
        chunkSize: 2000,
        chunkOverlap: 200
    })

    const chunks = await textSplitter.splitDocuments(docs)

    if (!chunks.some(c => c.pageContent.trim())) throw new EmptyDocumentError("No readable text. Scanned PDFs require OCR.")

    for (const c of chunks) {
        c.metadata.userId = String(userId)
        c.metadata.documentId = String(documentId)
        c.metadata.filename = filename
    }

    const vectorStore = getVectorStore()

    const BATCH = 40
    for (let i = 0; i < chunks.length; i += BATCH) {
        const batch = chunks.slice(i, i + BATCH)

        const vectors = await embeddings.embedDocuments(batch.map(c => c.pageContent))
        if (vectors.length !== batch.length || vectors.some(v => !v?.length))
            throw new Error(`Empty vector in batch starting at chunk ${i}`)

        await vectorStore.addVectors(vectors, batch)
        console.log(`Stored ${Math.min(i + BATCH, chunks.length)}/${chunks.length}`)

        if (i + BATCH < chunks.length)
            await new Promise(r => setTimeout(r, Number(process.env.EMBED_BATCH_DELAY_MS ?? 0)))
    }

    return chunks.length
}
export class EmptyDocumentError extends Error {}
