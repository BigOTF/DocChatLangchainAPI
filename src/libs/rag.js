import "dotenv/config"
import { ChatGroq } from "@langchain/groq"
import { ChatPromptTemplate, MessagesPlaceholder } from "@langchain/core/prompts"
import { StringOutputParser } from "@langchain/core/output_parsers"
import { MongoClient } from "mongodb"
import { MongoDBAtlasVectorSearch } from "@langchain/mongodb"
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai"

const client = new MongoClient(process.env.MONGODB_URL)
const collection = client.db().collection("chunks")

const embeddings = new GoogleGenerativeAIEmbeddings({
    model: "gemini-embedding-001"
})

const vectorStore = new MongoDBAtlasVectorSearch(embeddings, {
    collection,
    indexName: "vector_index",
    textKey: "text",
    embeddingKey: "embedding"
})

const reterieval = vectorStore.asRetriever({ k: 6 })

const chatModel = new ChatGroq({
    model: "openai/gpt-oss-120b"
})

const outputParser = new StringOutputParser()

const prompt = ChatPromptTemplate.fromMessages([
    ["system", `You answer questions using only the context below.
If the answer is not in the context, say you don't know.

Context:
{context}`],
    new MessagesPlaceholder("chatHistory"),
    ["human", "{question}"]
])

const chain = prompt.pipe(chatModel).pipe(outputParser)

let history = []
const MAX_TURNS = 3

export async function ask(question) {
    const docs = await reterieval.invoke(question)
    const context = docs.map((d) => d.pageContent).join("\n\n")

    const answer = await chain.invoke({
        question,
        context,
        chatHistory: history
    })
    history = [
        ...history,
        ["human", question],
        ["ai", answer]
    ].slice(-MAX_TURNS * 2)

    return answer
}

console.log(await ask("What is the VAT rate in the Nigeria Tax Act?"))
process.exit(0)