import passport from "passport"
import { Strategy } from "passport-local"
import { User } from "../mongoose/schema/User.js"
import bcrypt from "bcrypt"

passport.serializeUser((user, done) => {
    return done(null, user._id)
})

passport.deserializeUser(async (id, done) => {
    try {
        const findUser = await User.findById(id).select("-password")
        done(null, findUser)
    } catch(err) {
        done(err)
    }
})

passport.use(
    new Strategy(async (username, password, done) => {
        try {
            const findUsers = await User.findOne({ username })
            const isMatched = findUsers && bcrypt.compareSync(password, findUsers.password)

            if(!isMatched)
                return done(null, false)

            return done(null, findUsers)
        } catch(err) {
            done(err, null)
        }
    })
)