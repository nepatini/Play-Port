const express = require('express')

const app = express()
const PORT = process.env.PORT || 3000

app.use(express.json())

app.get('/api/health', (req, res) => {
    res.set('Cache-Control', 'no-store')
    res.json({ status: 'ok' })
})

function start() {
    return app.listen(PORT, '0.0.0.0', () => {
        console.log(`Server running on port ${PORT}`)
    })
}

if (require.main === module) {
    start()
}

module.exports = { app, start }