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
    db.transaction(() => {
        migrateSchema(db)
    }).immediate()
}

function migrateSchema(db) {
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
            role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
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

    migrateUserRoles(db)

    ensureColumns(db, 'clients', {
        maxGames: 'INTEGER NOT NULL DEFAULT 1000'
    })
    ensureColumns(db, 'games', gameColumns)
    db.exec('CREATE INDEX IF NOT EXISTS games_client ON games(clientId)')
}

function migrateUserRoles(db) {
    const userColumns = new Set(
        db.pragma('table_info(users)').map(column => column.name)
    )

    if (!userColumns.has('role')) {
        ensureColumns(db, 'users', {
            role: "TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member'))"
        })
        db.exec(`
            UPDATE users SET role = 'owner'
            WHERE (username = 'admin1' AND clientId = 1)
               OR (username = 'admin2' AND clientId = 2)
        `)
        return
    }

    const tableSql = db.prepare(
        "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'"
    ).get()?.sql?.toLowerCase() || ''

    if (!tableSql.includes("'owner'") || !tableSql.includes("'member'")) {
        db.exec(`
            CREATE TABLE users_new (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                password TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'member'
                    CHECK (role IN ('owner', 'member')),
                clientId INTEGER NOT NULL,
                FOREIGN KEY(clientId) REFERENCES clients(id)
            );

            INSERT INTO users_new (id, username, password, role, clientId)
            SELECT id, username, password,
                CASE lower(role)
                    WHEN 'admin' THEN 'owner'
                    WHEN 'owner' THEN 'owner'
                    ELSE 'member'
                END,
                clientId
            FROM users;

            DROP TABLE users;
            ALTER TABLE users_new RENAME TO users;
        `)
    }

    db.exec("UPDATE users SET role = 'owner' WHERE lower(role) = 'admin'")
}

module.exports = { initializeSchema }
