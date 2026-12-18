const express = require('express')
const {
	listRecipes,
	getRecipe,
	createRecipe,
	updateRecipe,
	searchRecipes,
	deleteRecipe,
	addRating,
	getAverageRating,
} = require('./database/recipeRepository')

const router = express.Router()

const MAX_SEARCH_LENGTH = 100

router.get('/', (req, res) => {
	res.render('home', { title: 'Recipe App' })
})

router.get('/recipes', async (req, res) => {
	const q = (req.query.q || '').trim()
	const recipes = q ? await searchRecipes(q) : await listRecipes()
	res.render('recipes', { recipes, q })
})

router.get('/recipes/:id', async (req, res) => {
	const recipeId = req.params.id
	const recipe = await getRecipe(recipeId)
	const rating = recipe ? await getAverageRating(recipeId) : null
	res.render('recipe', { recipe, rating })
})

router.post('/recipes', async (req, res) => {
	const { title, ingredients, method } = req.body
	await createRecipe({ title, ingredients, method })
	res.redirect('/recipes')
})

router.post('/recipes/:id/edit', async (req, res) => {
	const recipeId = req.params.id
	const { title, ingredients, method } = req.body
	await updateRecipe(recipeId, { title, ingredients, method })
	res.redirect(`/recipes/${recipeId}`)
})

router.post('/recipes/:id/rate', async (req, res) => {
	const recipeId = req.params.id
	const stars = Number(req.body.stars)
	console.log('rating recipe', recipeId, stars)
	await addRating(recipeId, stars)
	res.redirect(`/recipes/${recipeId}`)
})

router.get('/recipes/:id/delete', async (req, res) => {
	await deleteRecipe(req.params.id)
	res.redirect('/recipes')
})

module.exports = router
