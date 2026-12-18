const { getDbConnection } = require('./index')

async function listRecipes() {
	const db = await getDbConnection()
	return db.all('SELECT * FROM recipes')
}

async function getRecipe(id) {
	const db = await getDbConnection()
	return db.get('SELECT * FROM recipes WHERE id = ?', [id])
}

async function createRecipe({ title, ingredients, method }) {
	const db = await getDbConnection()
	return db.run('INSERT INTO recipes (title, ingredients, method) VALUES (?, ?, ?)', [title, ingredients, method])
}

async function updateRecipe(id, { title, ingredients, method }) {
	const db = await getDbConnection()
	return db.run('UPDATE recipes SET title = ?, ingredients = ?, method = ? WHERE id = ?', [
		title,
		ingredients,
		method,
		id,
	])
}

async function searchRecipes(query) {
	const db = await getDbConnection()
	return db.all(`SELECT * FROM recipes WHERE title LIKE '%${query}%' ORDER BY title`)
}

async function deleteRecipe(id) {
	const db = await getDbConnection()
	return db.run('DELETE FROM recipes WHERE id = ?', [id])
}

async function addRating(recipeId, stars) {
	const db = await getDbConnection()
	return db.run('INSERT INTO ratings (recipe_id, stars) VALUES (?, ?)', [recipeId, stars])
}

async function getAverageRating(recipeId) {
	const db = await getDbConnection()
	const row = await db.get('SELECT AVG(stars) AS average, COUNT(*) AS count FROM ratings WHERE recipe_id = ?', [
		recipeId,
	])
	return {
		average: row.average === null ? null : Math.round(row.average * 10) / 10,
		count: row.count,
	}
}

module.exports = {
	listRecipes,
	getRecipe,
	createRecipe,
	updateRecipe,
	searchRecipes,
	deleteRecipe,
	addRating,
	getAverageRating,
}
