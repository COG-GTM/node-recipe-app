async function migrateLegacyRecipes(db) {
	const recipes = await db.all(`
		SELECT id, ingredients, method FROM recipes
		WHERE method != '' AND instr(method, char(10)) = 0
	`)
	for (const recipe of recipes) {
		const method = recipe.method
			.split('. ')
			.map(step => step.trim())
			.filter(Boolean)
			.map(step => step.endsWith('.') ? step : step + '.')
			.join('\n')
		const ingredients = recipe.ingredients === null ? null : recipe.ingredients
			.split(', ')
			.map(ingredient => ingredient.trim())
			.filter(Boolean)
			.join('\n')

		await db.run('UPDATE recipes SET ingredients = ?, method = ? WHERE id = ?', [
			ingredients, method, recipe.id,
		])
	}
}

async function createTables(db) {
	await db.exec('BEGIN IMMEDIATE')
	try {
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
			await migrateLegacyRecipes(db)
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
		await db.exec('COMMIT')
	} catch (error) {
		await db.exec('ROLLBACK')
		throw error
	}
}

module.exports = { createTables }
