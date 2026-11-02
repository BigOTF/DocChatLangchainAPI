import { Router } from "express"
import { body, validationResult } from "express-validator"
import passport from "passport"
import { requireAuth } from "../middleware/requireAuth.js"

const router = Router()

router.get("/api/auth/me", requireAuth, (req, res) => {
    return res.status(200).send(req.user)
})

router.post("/api/auth/login", 
    body("username")
        .isString().withMessage("Username must be a string")
        .trim()
        .notEmpty().withMessage("username is required"),
    body("password")
        .isString().withMessage("password must be a string")
        .trim()
        .notEmpty().withMessage("password is required"),
    (req, res, next) => {
        const errors = validationResult(req)
        if(!errors.isEmpty())
            return res.status(400).send({ errors: errors.array() })

        next()
    },
    passport.authenticate("local"),
    (req, res) => {
        return res.status(200).send({ msg: `Welcome to Doc chat` })
    }
)

router.post("/api/auth/logout", requireAuth, (req, res, next) => {
    req.logout((err) => {
        if (err) return next(err)
        req.session.destroy(() => res.send({ msg: "Logged out" }))
    })
})

export default router