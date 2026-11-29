const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')

function hashPassword(password) {
    return bcrypt.hashSync(password, 10)
}

function checkPassword(password, hashedPassword) {
    return bcrypt.compareSync(password, hashedPassword)
}

function createToken(user) {
    return jwt.sign(
        {
            userId: user.id,
            clientId: user.clientId,
            role: user.role
        },
        process.env.TOKEN_SECRET,
        {
            expiresIn: '2h',
            algorithm: 'HS256'
        }
    )
}

function verifyToken(token) {
    return jwt.verify(token, process.env.TOKEN_SECRET, {
        algorithms: ['HS256']
    })
}

function authenticate(req, res, next) {
    const authorization = req.headers.authorization

    if (!authorization || !authorization.startsWith('Bearer ')) {
        return res.status(401).json({
            message: 'Login required'
        })
    }

    const token = authorization.split(' ')[1]

    try {
        req.user = verifyToken(token)
    } catch {
        return res.status(401).json({
            message: 'Invalid or expired token'
        })
    }

    next()
}

function requireAdmin(req, res, next) {
    if (req.user.role !== 'admin') {
        return res.status(403).json({
            message: 'Access denied'
        })
    }

    next()
}

module.exports = {
    hashPassword,
    checkPassword,
    createToken,
    verifyToken,
    authenticate,
    requireAdmin
}