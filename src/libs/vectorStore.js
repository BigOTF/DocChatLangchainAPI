import mongoose from "mongoose"
import { MongoDBAtlasVectorSearch } from "@langchain/mongodb"
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai"

export const embeddings = new GoogleGenerativeAIEmbeddings({
    model: "gemini-embedding-001"
})

export const getVectorStore = () =>
    new MongoDBAtlasVectorSearch(embeddings, {
        collection: mongoose.connection.getClient().db().collection("chunks"),
        indexName: "vector_index",
        textKey: "text",
        embeddingKey: "embedding"
    })

export const getCollection = () =>
    mongoose.connection.getClient().db().collection("chunks")