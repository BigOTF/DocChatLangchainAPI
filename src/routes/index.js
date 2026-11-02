import { Router } from "express"
import RegisterRoute from "./register.js"
import LoginRoute from "./login.js"
import DocumentRoute from "./documents.js"

const router = Router()

router.use(RegisterRoute)
router.use(LoginRoute)
router.use(DocumentRoute)

export default router