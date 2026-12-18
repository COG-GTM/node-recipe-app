const sqlite3 = require('sqlite3')
const { open } = require('sqlite')

async function getDbConnection(filename = './database.sqlite') {
	const db = await open({
		filename,
		driver: sqlite3.Database,
	})
	await db.exec('PRAGMA foreign_keys = ON')
	return db
}

module.exports = { getDbConnection }
