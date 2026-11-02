import "dotenv/config"
import express from "express"
import routes from "./routes/index.js"

const PORT = process.env.PORT || 3000

const app = express()
app.use(express.json())

app.use(routes)


app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT} and that's period...`)
})