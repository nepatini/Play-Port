const fs = require('fs')
const path = require('path')
const { createDatabase } = require('../electron/database.cjs')
const { createApp } = require('./app.cjs')
const { seedDatabase } = require('./seed.cjs')

function startServer() {
    const environment = process.env

    if (!environment.TOKEN_SECRET) {
        throw new Error('TOKEN_SECRET must be set before starting the API')
    }

    const databasePath = environment.DB_PATH ||
        path.join(__dirname, 'playport.db')
    fs.mkdirSync(path.dirname(databasePath), { recursive: true })
    const database = createDatabase(
        databasePath,
        { validateLocalPath: false }
    )

    if (environment.SEED_DEMO === 'true') {
        seedDatabase(database, environment)
    }

    const app = createApp(database)
    const port = environment.PORT || 3000
    const server = app.listen(port, () => {
        console.log(`Server running on port ${port}`)
    })

    server.on('close', () => database.close())
    return server
}

if (require.main === module) {
    require('dotenv').config()
    startServer()
}

module.exports = { startServer }
