import "dotenv/config"
import { ChatGroq } from "@langchain/groq"
import { ChatPromptTemplate, MessagesPlaceholder } from "@langchain/core/prompts"
import { StringOutputParser } from "@langchain/core/output_parsers"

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

export async function generateAnswer({ question, context, chatHistory }) {
    return chain.invoke({ question, context, chatHistory })
}