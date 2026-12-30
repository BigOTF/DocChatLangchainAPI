import mongoose from "mongoose"
import { MongoDBAtlasVectorSearch } from "@langchain/mongodb"
import { embed } from "./google.js"

const embeddings = { embedQuery: async text => (await embed([text]))[0], embedDocuments: embed }

export const getVectorStore = () =>
    new MongoDBAtlasVectorSearch(embeddings, {
        collection: mongoose.connection.getClient().db().collection("chunks"),
        indexName: "vector_index",
        textKey: "text",
        embeddingKey: "embedding"
    })

export const getCollection = () =>
    mongoose.connection.getClient().db().collection("chunks")