function normalizeTag(tag) {
	return tag
		.replace(/[ \t\r\n\u2028\u2029]+/g, whitespace => /[\r\n\u2028\u2029]/.test(whitespace) ? ' ' : whitespace)
		.trim()
		.toLowerCase()
}

function normalizeTags(tags) {
	return [...new Set(tags.split(',').map(normalizeTag).filter(Boolean))].join(', ')
}

async function listRecipes(db, tag = '') {
	const normalizedTag = normalizeTag(tag)
	if (!normalizedTag) return db.all('SELECT * FROM recipes ORDER BY id')
	if (normalizedTag.includes(',')) return []
	return db.all("SELECT * FROM recipes WHERE instr(', ' || tags || ',', ', ' || ? || ',') > 0 ORDER BY id", [
		normalizedTag,
	])
}

function listCollections(db) {
	return db.all('SELECT * FROM collections ORDER BY name, id')
}

function getCollection(db, id) {
	return db.get('SELECT * FROM collections WHERE id = ?', [id])
}

function listCollectionRecipes(db, id) {
	return db.all(`
		SELECT recipes.* FROM recipes
		JOIN collection_recipes ON recipes.id = collection_recipes.recipe_id
		WHERE collection_recipes.collection_id = ?
		ORDER BY recipes.id
	`, [id])
}

function listAvailableRecipes(db, id) {
	return db.all(`
		SELECT recipes.id, recipes.title FROM recipes
		WHERE NOT EXISTS (
			SELECT 1 FROM collection_recipes
			WHERE collection_id = ? AND recipe_id = recipes.id
		)
		ORDER BY recipes.title, recipes.id
	`, [id])
}

async function importRecipes(db, recipes) {
	await db.exec('BEGIN')
	try {
		for (const { title, description, ingredients, method, tags } of recipes) {
			await db.run('INSERT INTO recipes (title, description, ingredients, method, tags) VALUES (?, ?, ?, ?, ?)', [
				title, description, ingredients, method, tags,
			])
		}
		await db.exec('COMMIT')
	} catch (error) {
		await db.exec('ROLLBACK')
		throw error
	}
}

module.exports = { normalizeTags, listRecipes, listCollections, getCollection, listCollectionRecipes, listAvailableRecipes, importRecipes }
