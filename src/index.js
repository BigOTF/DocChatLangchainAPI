import "dotenv/config"
import { startJobs } from "./scripts/jobs.js"
import "./strategy/local.js"
import { fileURLToPath } from "node:url"
import express from "express"
import routes from "./routes/index.js"
import mongoose from "mongoose"
import session from "express-session"
import MongoStore from "connect-mongo"
import passport from "passport"

const PORT = process.env.PORT || 3000
const MONGODB_URL = process.env.MONGODB_URL
const SESSION_SECRET = process.env.SESSION_SECRET

if (!MONGODB_URL || !SESSION_SECRET)
    throw new Error("Missing MONGODB_URL or SESSION_SECRET")

const app = express()
app.use(express.json())

mongoose.connect(MONGODB_URL)
    .then(async () => {
        await startJobs()
        console.log("Connected to Database")
        app.listen(PORT, () => {
            console.log(`Server is running on port ${PORT} and that's period...`)
        })
    })
    .catch((err) => {
        console.error(`Database connection failed: ${err.message}`)
        process.exit(1)
    })

app.set("trust proxy", 1)

app.use(session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
        mongoUrl: MONGODB_URL
    }),
    cookie: {
        maxAge: 1000 * 60 * 60 * 24,
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax"
    }
}));

app.use(passport.initialize())
app.use(passport.session())

app.use(routes)
app.get("/demo/chat.js", (req, res) => res.sendFile("demo.js", { root: import.meta.dirname }))
app.get("/demo/marked.js", (req, res) => res.sendFile(fileURLToPath(import.meta.resolve("marked"))))
app.get("/demo/purify.js", (req, res) => res.sendFile(fileURLToPath(import.meta.resolve("dompurify"))))
app.get("/demo", (req, res) => res.sendFile("demo.html", { root: import.meta.dirname }))

app.get("/", (req, res) => {
    if (req.accepts(["json", "html"]) === "html") return res.redirect("/demo")
    return res.status(200).send({ msg: "Welcome to the DOC_CHAT API"})
})