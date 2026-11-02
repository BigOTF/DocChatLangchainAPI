import { Router } from "express"
import { User } from "../mongoose/schema/User.js"
import { body, validationResult, matchedData } from "express-validator"
import { hashPassword } from "../utils/helper.js"

const router = Router()

router.post("/api/auth/register", 
    body("username")
        .isString().withMessage("Username must be a string")
        .trim()
        .notEmpty().withMessage("username is required")
        .isLength({ max: 30 }).withMessage("Username must be at most 30 characters long"),
    body("password")
        .isString().withMessage("password must be a string")
        .trim()
        .notEmpty().withMessage("password is required")
        .isLength({ min: 6 }).withMessage("password must be at least 6 characters long")
    ,
    async (req, res) => {
        const errors = validationResult(req)
        if(!errors.isEmpty())
            return res.status(400).send({ errors: errors.array() })

        const { username, password } = matchedData(req)
        const hashedPassword = hashPassword(password)

        const userExist = await User.findOne({ username })
        if(userExist)
            return res.status(409).send({ msg: "username already taken" })

        try {
            const newUser = new User({ username, password: hashedPassword })
            await newUser.save()
            return res.status(201).send({ msg: "User registered successfully" })
        } catch (err) {
            if (err.code === 11000)
                return res.status(409).send({ msg: "Username already taken" })
            return res.sendStatus(500)
        }
    }
)

export default router 