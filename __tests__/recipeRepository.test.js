const { initializeTestDb } = require('./test-database');

jest.mock('../src/database', () => ({
  getDbConnection: () => require('./test-database').getTestDbConnection()
}));

const {
  listRecipes,
  getRecipe,
  createRecipe,
  updateRecipe,
  searchRecipes,
  addRating,
  getAverageRating
} = require('../src/database/recipeRepository');

describe('recipeRepository', () => {
  let db;

  beforeEach(async () => {
    db = await initializeTestDb();
  });

  afterEach(async () => {
    if (db) {
      await db.close();
    }
  });

  test('createRecipe and getRecipe round-trip a recipe', async () => {
    const { lastID } = await createRecipe({ title: 'Pancakes', ingredients: 'Flour\nMilk', method: 'Mix\nFry' });

    const recipe = await getRecipe(lastID);
    expect(recipe.title).toBe('Pancakes');
    expect(recipe.ingredients).toBe('Flour\nMilk');
  });

  test('updateRecipe changes an existing recipe', async () => {
    const { lastID } = await createRecipe({ title: 'Toast', ingredients: 'Bread', method: 'Toast it' });

    await updateRecipe(lastID, { title: 'Cheese Toast', ingredients: 'Bread\nCheese', method: 'Toast it' });

    const recipe = await getRecipe(lastID);
    expect(recipe.title).toBe('Cheese Toast');
  });

  test('listRecipes returns all recipes', async () => {
    await createRecipe({ title: 'One', ingredients: 'a', method: 'b' });
    await createRecipe({ title: 'Two', ingredients: 'a', method: 'b' });

    const recipes = await listRecipes();
    expect(recipes).toHaveLength(2);
  });

  test('searchRecipes matches titles case-insensitively', async () => {
    await createRecipe({ title: 'Chocolate Chip Cookies', ingredients: 'a', method: 'b' });
    await createRecipe({ title: 'Caesar Salad', ingredients: 'a', method: 'b' });

    const results = await searchRecipes('cookie');
    expect(results).toHaveLength(1);
    expect(results[0].title).toBe('Chocolate Chip Cookies');
  });

  test('getAverageRating averages all ratings for a recipe', async () => {
    const { lastID } = await createRecipe({ title: 'Soup', ingredients: 'a', method: 'b' });

    await addRating(lastID, 5);
    await addRating(lastID, 4);
    await addRating(lastID, 4);

    const rating = await getAverageRating(lastID);
    expect(rating.count).toBe(3);
    expect(rating.average).toBe(4.3);
  });

  test('getAverageRating returns null when there are no ratings', async () => {
    const { lastID } = await createRecipe({ title: 'Bread', ingredients: 'a', method: 'b' });

    const rating = await getAverageRating(lastID);
    expect(rating).toEqual({ average: null, count: 0 });
  });
});
