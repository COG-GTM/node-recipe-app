const path = require('path')
const { getDbConnection } = require('../src/database/connection')
const { createTables } = require('../src/database/schema')

const testDbPath = path.join(__dirname, '..', `test-database-${process.env.JEST_WORKER_ID}.sqlite`)

async function getTestDbConnection() {
	return getDbConnection(testDbPath)
}

async function initializeTestDb() {
	const db = await getTestDbConnection()
	await createTables(db)
	return db
}

module.exports = { testDbPath, getTestDbConnection, initializeTestDb }
