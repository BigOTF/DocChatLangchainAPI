import "dotenv/config"
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf"
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters"
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai"
import { MongoClient } from "mongodb"
import { MongoDBAtlasVectorSearch } from "@langchain/mongodb"

const client = new MongoClient(process.env.MONGODB_URL)

const loader = new PDFLoader("./data/tax1.pdf")
const docs = await loader.load()

const textSplitter = new RecursiveCharacterTextSplitter({
    chunkSize: 2000,
    chunkOverlap: 200
})

const chunks = await textSplitter.splitDocuments(docs)

const embeddings = new GoogleGenerativeAIEmbeddings({
    model: "gemini-embedding-001"
})

const collection = client.db().collection("chunks")

const vectorStore = new MongoDBAtlasVectorSearch(embeddings, {
    collection,
    indexName: "vector_index",
    textKey: "text",
    embeddingKey: "embedding"
})

const BATCH = 40
for (let i = 0; i < chunks.length; i += BATCH) {
    const batch = chunks.slice(i, i + BATCH)

    const vectors = await embeddings.embedDocuments(batch.map(c => c.pageContent))
    if (vectors.some(v => !v?.length))
        throw new Error(`Empty vector in batch starting at chunk ${i}`)

    await vectorStore.addVectors(vectors, batch)
    console.log(`Stored ${Math.min(i + BATCH, chunks.length)}/${chunks.length}`)
    await new Promise(r => setTimeout(r, 40000))
}

await client.close()
