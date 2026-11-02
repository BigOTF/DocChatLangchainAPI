import { Router } from "express"
import RegisterRoute from "./register.js"
import LoginRoute from "./login.js"

const router = Router()

router.use(RegisterRoute)
router.use(LoginRoute)

export default router