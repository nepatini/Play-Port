const express = require('express')
const { checkPassword, createToken } = require('../auth.cjs')

function createAuthRouter(db) {
    const router = express.Router()

    router.post('/login', (req, res) => {
        const { username, password } = req.body || {}

        if (
            typeof username !== 'string' ||
            typeof password !== 'string' ||
            !username.trim() ||
            !password
        ) {
            return res.status(400).json({
                message: 'Enter username and password'
            })
        }

        const user = db.getUser(username)

        if (!user || !checkPassword(password, user.password)) {
            return res.status(401).json({
                message: 'Invalid username or password'
            })
        }

        const token = createToken(user)

        res.json({
            token,
            username: user.username,
            role: user.role,
            clientId: user.clientId
        })
    })

    return router
}

module.exports = { createAuthRouter }
