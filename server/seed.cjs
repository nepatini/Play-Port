const { hashPassword } = require('./auth.cjs')

function seedDatabase(db, environment = process.env) {
    const passwords = {
        admin1: environment.ADMIN1_PASSWORD,
        user1: environment.MEMBER1_PASSWORD,
        admin2: environment.ADMIN2_PASSWORD
    }
    const missingPassword = Object.entries(passwords).find(([, password]) =>
        typeof password !== 'string' || password.length === 0
    )

    if (missingPassword) {
        throw new Error(
            `Missing password environment variable for ${missingPassword[0]}`
        )
    }

    db.seedClient(1, 'Client 1')
    db.seedClient(2, 'Client 2')

    db.seedUser('admin1', hashPassword(passwords.admin1), 'admin', 1)
    db.seedUser('user1', hashPassword(passwords.user1), 'member', 1)
    db.seedUser('admin2', hashPassword(passwords.admin2), 'admin', 2)
}

module.exports = { seedDatabase }