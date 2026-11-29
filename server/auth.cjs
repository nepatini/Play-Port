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

module.exports = {
    hashPassword,
    checkPassword,
    createToken,
    verifyToken
}
