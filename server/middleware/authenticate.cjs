const { verifyToken } = require('../auth.cjs')

function createAuthenticate(db) {
    return (req, res, next) => {
        const authorization = req.headers.authorization
        if (!authorization?.startsWith('Bearer ')) {
            return res.status(401).json({ message: 'Login required' })
        }

        let claims
        try {
            claims = verifyToken(authorization.slice('Bearer '.length))
        } catch {
            return res.status(401).json({ message: 'Invalid or expired token' })
        }

        const user = Number.isSafeInteger(claims?.userId)
            ? db.getUserById(claims.userId)
            : null
        if (!user || user.clientId !== claims.clientId ||
            user.role !== claims.role || !['owner', 'member'].includes(user.role)) {
            return res.status(401).json({ message: 'Invalid or expired session' })
        }

        req.user = user
        next()
    }
}

module.exports = { createAuthenticate }
