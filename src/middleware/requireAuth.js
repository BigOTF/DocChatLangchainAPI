export function requireAuth(req, res, next) {
    req.isAuthenticated() ? next() : res.status(401).send({ msg: "Not logged in" })
}