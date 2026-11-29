const gameColumns = {
    platform: 'TEXT',
    appId: 'TEXT',
    launchTarget: 'TEXT',
    launchType: 'TEXT'
}

function ensureColumns(db, tableName, columns) {
    const existingColumns = new Set(
        db.pragma(`table_info(${tableName})`).map(column => column.name)
    )

    for (const [columnName, columnType] of Object.entries(columns)) {
        if (!existingColumns.has(columnName)) {
            db.exec(
                `ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnType}`
            )
        }
    }
}

function initializeSchema(db) {
    db.exec(`
        CREATE TABLE IF NOT EXISTS clients (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            maxGames INTEGER NOT NULL DEFAULT 1000
        );

        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            password TEXT NOT NULL,
            clientId INTEGER NOT NULL,
            FOREIGN KEY(clientId) REFERENCES clients(id)
        );

        CREATE TABLE IF NOT EXISTS games (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            gamePath TEXT NOT NULL,
            clientId INTEGER NOT NULL,
            platform TEXT,
            appId TEXT,
            launchTarget TEXT,
            launchType TEXT
        );
    `)

    const userColumns = new Set(
        db.pragma('table_info(users)').map(column => column.name)
    )
    if (userColumns.has('role')) {
        db.exec('ALTER TABLE users DROP COLUMN role')
    }

    ensureColumns(db, 'clients', {
        maxGames: 'INTEGER NOT NULL DEFAULT 1000'
    })
    ensureColumns(db, 'games', gameColumns)
    db.exec('CREATE INDEX IF NOT EXISTS games_client ON games(clientId)')
}

module.exports = { initializeSchema }
