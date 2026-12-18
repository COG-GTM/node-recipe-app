const { getDbConnection } = require('./connection')
const { createTables } = require('./schema')
const { createInitialRecords } = require('./seedData')

async function initializeDb() {
	const db = await getDbConnection()
	try {
		await createTables(db)
		await createInitialRecords(db)
	} finally {
		await db.close()
	}
}

module.exports = { getDbConnection, initializeDb }
