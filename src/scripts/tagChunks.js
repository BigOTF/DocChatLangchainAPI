import "dotenv/config"
import { MongoClient } from "mongodb"

const client = new MongoClient(process.env.MONGODB_URL)
const collection = client.db().collection("chunks")

const result = await collection.updateMany({}, {
    $set: { userId: "userA", documentId: "doc1" }
})
console.log(`Tagged ${result.modifiedCount} chunks`)

await client.close()