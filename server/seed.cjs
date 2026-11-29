const { hashPassword } = require('./auth.cjs')

function seedDatabase(db) {
    db.seedClient(1, 'Client 1')
    db.seedClient(2, 'Client 2')

    db.seedUser('admin1', hashPassword('Admin123'), 'admin', 1)
    db.seedUser('user1', hashPassword('User123'), 'member', 1)
    db.seedUser('admin2', hashPassword('Admin123'), 'admin', 2)
}

module.exports = { seedDatabase }