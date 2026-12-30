import { rateLimit, ipKeyGenerator } from "express-rate-limit"

export const perUser = limit => rateLimit({
    windowMs: 60000, limit, keyGenerator: req => req.user ? String(req.user._id) : ipKeyGenerator(req.ip),
    standardHeaders: "draft-7", legacyHeaders: false,
    message: { msg: "Too many requests. Please wait before retrying." }
})
