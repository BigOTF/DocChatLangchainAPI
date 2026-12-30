import "dotenv/config"
import fs from "fs/promises"
import { readPdf } from "./ocr.js"
import { Document } from "@langchain/core/documents"
import { DocxLoader } from "@langchain/community/document_loaders/fs/docx"
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters"

export async function ingestFile({ filePath, upload, mimetype, filename, userId, documentId }) {

    let docs
    
    if (mimetype === "application/pdf") {
        docs = await readPdf(upload)
    } else if (mimetype === "text/plain") {
        const text = upload ? upload.toString("utf8") : await fs.readFile(filePath, "utf-8")
        docs = [new Document({ pageContent: text, metadata: { source: filename } })]
    } else if (mimetype.includes("wordprocessingml")) {
        docs = await new DocxLoader(new Blob([upload])).load()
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

    return chunks.map(({ pageContent, metadata }, position) => ({
        ...metadata, position, text: pageContent
    }))
}
export class EmptyDocumentError extends Error {}
