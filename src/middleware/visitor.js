import mongoose from "mongoose"

// Keep guest ownership separate from Passport authentication.
export function visitor(req, res, next) {
    if (req.user) {
        req.ownerId = req.user._id
    } else {
        const now = Date.now()
        if (!req.session.guest || req.session.guest.until <= now) {
            req.session.guest = {
                id: new mongoose.Types.ObjectId().toString(),
                until: now + 86400000
            }
        }
        req.ownerId = req.session.guest.id
        req.guestExpiry = new Date(req.session.guest.until)
    }
    res.set("Cache-Control", "private, no-store")
    next()
}
