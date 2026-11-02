import { Router } from "express"

const router = Router()

router.get("/api/auth/register", (req, res) => {
    return res.status(200).send({ msg: "Register route" })
})

export default router