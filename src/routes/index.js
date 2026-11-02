import { Router } from "express"
import RegisterRoute from "./register.js"

const router = Router()

router.use(RegisterRoute)


export default router