const { verifyToken } = require('../auth.cjs')

function authenticate(req, res, next) {
    const authorization = req.headers.authorization

    if (!authorization || !authorization.startsWith('Bearer ')) {
        return res.status(401).json({
            message: 'Login required'
        })
    }

    const token = authorization.slice('Bearer '.length)

    try {
        req.user = verifyToken(token)
    } catch {
        return res.status(401).json({
            message: 'Invalid or expired token'
        })
    }

    next()
}

module.exports = { authenticate }
