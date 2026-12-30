import { rateLimit } from "express-rate-limit"

export const perUser = limit => rateLimit({
    windowMs: 60000, limit, keyGenerator: req => String(req.user._id),
    standardHeaders: "draft-7", legacyHeaders: false,
    message: { msg: "Too many requests. Please wait before retrying." }
})
