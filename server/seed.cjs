const { hashPassword } = require('./auth.cjs')

function seedDatabase(db, environment = process.env) {
    const users = [
        { username: 'user1', passwordKey: 'USER1_PASSWORD', clientId: 1 },
        { username: 'user2', passwordKey: 'USER2_PASSWORD', clientId: 2 },
        { username: 'user3', passwordKey: 'USER3_PASSWORD', clientId: 3 }
    ]
    const missingPasswords = users
        .filter(({ passwordKey }) =>
            typeof environment[passwordKey] !== 'string' ||
            environment[passwordKey].length === 0
        )
        .map(({ passwordKey }) => passwordKey)

    if (missingPasswords.length > 0) {
        throw new Error(
            `Missing required password environment variables: ${missingPasswords.join(', ')}`
        )
    }

    for (const user of users) {
        db.seedClient(user.clientId, `Client ${user.clientId}`)
    }

    db.deleteUser('admin1')
    db.deleteUser('admin2')

    for (const user of users) {
        db.seedUser(
            user.username,
            hashPassword(environment[user.passwordKey]),
            user.clientId
        )
    }
}

module.exports = { seedDatabase }