const express = require('express')
const { getDbConnection } = require('./database')
const {
	normalizeTags, listRecipes, listCollections, getCollection, listCollectionRecipes, listAvailableRecipes, importRecipes,
} = require('./database/queries')

const router = express.Router()

function withDb(handler) {
	return async (req, res) => {
		const db = await getDbConnection()
		try {
			await handler(req, res, db)
		} finally {
			await db.close()
		}
	}
}

function validateImport(recipes) {
	if (!Array.isArray(recipes)) {
		return { error: 'Expected a JSON array of recipes.' }
	}

	const validated = []
	for (const [index, recipe] of recipes.entries()) {
		if (!recipe || typeof recipe.title !== 'string') {
			return { error: `Recipe ${index + 1} must have a text title.` }
		}
		const { title, description = null, ingredients = '', method = '', tags = '' } = recipe
		if ([description, ingredients, method].some(field => field !== null && typeof field !== 'string') ||
			typeof tags !== 'string') {
			return { error: `Recipe ${index + 1} must use text for description, ingredients, method and tags.` }
		}
		validated.push({
			title: title.replace(/[\r\n\u2028\u2029]+/g, ' '),
			description,
			ingredients,
			method,
			tags: normalizeTags(tags),
		})
	}
	return { recipes: validated }
}

const importBodyLimit = '5mb'
router.post('/recipes/import', [
	express.json({ limit: importBodyLimit }),
	express.urlencoded({ extended: true, limit: importBodyLimit }),
], withDb(async (req, res, db) => {
	const isForm = req.is('application/x-www-form-urlencoded')
	const json = isForm ? req.body?.json : ''
	let payload = req.body
	if (isForm) {
		try {
			payload = JSON.parse(json)
		} catch {
			return res.status(400).render('import', { error: 'Enter valid JSON.', json })
		}
	}

	const { error, recipes } = validateImport(payload)
	if (error) {
		if (isForm) return res.status(400).render('import', { error, json })
		return res.status(400).json({ error })
	}

	await importRecipes(db, recipes)
	if (isForm) return res.redirect('/recipes')
	res.status(201).json({ imported: recipes.length })
}))

router.use(express.json())
router.use(express.urlencoded({ extended: true }))

router.get('/', (req, res) => {
	res.render('home', { title: 'Recipe App' })
})

router.get('/recipes', withDb(async (req, res, db) => {
	const tag = typeof req.query.tag === 'string' ? req.query.tag.trim() : ''
	const recipes = await listRecipes(db, tag)
	res.render('recipes', { recipes, tag })
}))

router.get('/recipes/export', withDb(async (req, res, db) => {
	res.attachment('recipes.json').json(await listRecipes(db))
}))

router.get('/recipes/import', (req, res) => {
	res.render('import')
})

router.get('/recipes/:id', withDb(async (req, res, db) => {
	const recipeId = req.params.id
	const recipe = await db.get('SELECT * FROM recipes WHERE id = ?', [recipeId])
	res.render('recipe', { recipe })
}))

router.post('/recipes', withDb(async (req, res, db) => {
	const { title, ingredients, method, tags = '' } = req.body
	if (typeof tags !== 'string') return res.status(400).send('Tags must be comma-separated text.')
	await db.run('INSERT INTO recipes (title, ingredients, method, tags) VALUES (?, ?, ?, ?)', [
		title, ingredients, method, normalizeTags(tags),
	])
	res.redirect('/recipes')
}))

router.post('/recipes/:id/edit', withDb(async (req, res, db) => {
	const recipeId = req.params.id
	const { title, ingredients, method, tags } = req.body
	if (tags !== undefined && typeof tags !== 'string') return res.status(400).send('Tags must be comma-separated text.')
	await db.run('UPDATE recipes SET title = ?, ingredients = ?, method = ?, tags = COALESCE(?, tags) WHERE id = ?', [
		title,
		ingredients,
		method,
		tags === undefined ? null : normalizeTags(tags),
		recipeId,
	])
	res.redirect(`/recipes/${recipeId}`)
}))

router.get('/collections', withDb(async (req, res, db) => {
	res.render('collections', { collections: await listCollections(db) })
}))

router.post('/collections', withDb(async (req, res, db) => {
	const name = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
	if (!name) {
		return res.status(400).render('collections', {
			collections: await listCollections(db),
			error: 'Enter a collection name.',
		})
	}
	const { lastID } = await db.run('INSERT INTO collections (name) VALUES (?)', [name])
	res.redirect(`/collections/${lastID}`)
}))

router.get('/collections/:id', withDb(async (req, res, db) => {
	const collection = await getCollection(db, req.params.id)
	if (!collection) return res.status(404).send('Collection not found.')
	const recipes = await listCollectionRecipes(db, collection.id)
	const availableRecipes = await listAvailableRecipes(db, collection.id)
	res.render('collection', { collection, recipes, availableRecipes })
}))

router.get('/collections/:id/export', withDb(async (req, res, db) => {
	const collection = await getCollection(db, req.params.id)
	if (!collection) return res.status(404).send('Collection not found.')
	res.attachment(`collection-${collection.id}.json`).json(await listCollectionRecipes(db, collection.id))
}))

router.post('/collections/:id/recipes', withDb(async (req, res, db) => {
	const collection = await getCollection(db, req.params.id)
	if (!collection) return res.status(404).send('Collection not found.')
	const recipeId = req.body?.recipeId
	if (typeof recipeId !== 'string' && !Number.isSafeInteger(recipeId)) {
		return res.status(400).send('Select a recipe.')
	}
	const recipe = await db.get('SELECT id FROM recipes WHERE id = ?', [recipeId])
	if (!recipe) return res.status(404).send('Recipe not found.')
	await db.run('INSERT INTO collection_recipes (collection_id, recipe_id) VALUES (?, ?) ON CONFLICT DO NOTHING', [
		collection.id, recipe.id,
	])
	res.redirect(`/collections/${collection.id}`)
}))

router.post('/collections/:id/recipes/:recipeId/remove', withDb(async (req, res, db) => {
	const collection = await getCollection(db, req.params.id)
	if (!collection) return res.status(404).send('Collection not found.')
	await db.run('DELETE FROM collection_recipes WHERE collection_id = ? AND recipe_id = ?', [
		collection.id, req.params.recipeId,
	])
	res.redirect(`/collections/${collection.id}`)
}))

module.exports = router
