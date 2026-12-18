async function createTables(db) {
	// Create the 'recipes' table to store recipe information
	await db.exec(`CREATE TABLE IF NOT EXISTS recipes (
    id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    ingredients TEXT,
    method TEXT,
    tags TEXT NOT NULL DEFAULT ''
  )`)
	const columns = await db.all('PRAGMA table_info(recipes)')
	if (!columns.some(column => column.name === 'tags')) {
		await db.exec("ALTER TABLE recipes ADD COLUMN tags TEXT NOT NULL DEFAULT ''")
	}

	await db.exec(`
    CREATE TABLE IF NOT EXISTS collections (
      id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
      name TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS collection_recipes (
      collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
      PRIMARY KEY (collection_id, recipe_id)
    );
  `)
}

module.exports = { createTables }
