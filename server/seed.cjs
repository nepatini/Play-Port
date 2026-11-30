const { hashPassword } = require('./auth.cjs')

const demoUsers = [
    { username: 'admin', clientId: 1, role: 'admin', passwordKey: 'ADMIN_PASSWORD' },
    { username: 'user1', clientId: 1, role: 'member', passwordKey: 'USER1_PASSWORD' },
    { username: 'user2', clientId: 2, role: 'member', passwordKey: 'USER2_PASSWORD' },
    { username: 'user3', clientId: 3, role: 'member', passwordKey: 'USER3_PASSWORD' }
]

function seedDatabase(db, environment = process.env) {
    const accounts = demoUsers.map(user => ({ ...user, existing: db.getUser(user.username) }))
    const conflict = accounts.find(user => user.existing && user.existing.clientId !== user.clientId)
    if (conflict) {
        throw new Error('Demo account belongs to another client: ' + conflict.username)
    }

    const newUsers = accounts.filter(user => !user.existing)
    const missing = newUsers
        .map(user => user.passwordKey)
        .filter(key => typeof environment[key] !== 'string' || !environment[key].trim())

    if (missing.length > 0) {
        throw new Error('Missing required password environment variables: ' + missing.join(', '))
    }

    db.seedClient(1, 'Client 1')
    db.seedClient(2, 'Client 2')
    db.seedClient(3, 'Client 3')

    for (const { username, clientId, role, passwordKey, existing } of accounts) {
        if (!existing) {
            db.seedUser(username, hashPassword(environment[passwordKey]), 'member', clientId)
        } else if (role === 'member' && existing.role !== 'member') {
            db.updateUserRole(username, clientId, 'member')
        }
    }

    db.setAdmin('admin', 1)
}

module.exports = { seedDatabase }
