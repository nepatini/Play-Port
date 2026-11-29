const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')
const { createDatabase } = require('../../electron/database.cjs')
const { checkPassword } = require('../auth.cjs')
const { seedDatabase } = require('../seed.cjs')

test('Demo account seeding requires environment passwords and stores hashes', () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'playport-seed-test-'))
    const db = createDatabase(path.join(folder, 'test.db'))

    try {
        assert.throws(
            () => seedDatabase(db, {}),
            /Missing password environment variable/
        )

        const passwords = {
            ADMIN1_PASSWORD: 'admin-one-test',
            MEMBER1_PASSWORD: 'member-one-test',
            ADMIN2_PASSWORD: 'admin-two-test'
        }
        seedDatabase(db, passwords)

        const admin = db.getUser('admin1')
        assert.ok(admin)
        assert.notEqual(admin.password, passwords.ADMIN1_PASSWORD)
        assert.equal(
            checkPassword(passwords.ADMIN1_PASSWORD, admin.password),
            true
        )
        assert.equal(db.getUser('user1').role, 'member')
        assert.equal(db.getUser('admin2').clientId, 2)
    } finally {
        db.close()
        fs.rmSync(folder, { recursive: true, force: true })
    }
})
