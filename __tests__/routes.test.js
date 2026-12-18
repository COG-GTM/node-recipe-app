const request = require('supertest');
const express = require('express');
const routes = require('../src/routes');
const { createInitialRecords } = require('../src/database/seedData');
const { initializeTestDb } = require('./test-database');

// Mock the database module to use test database
jest.mock('../src/database', () => ({
  getDbConnection: () => require('./test-database').getTestDbConnection()
}));

// Simple app setup for testing
function createTestApp() {
  const app = express();
  
  // Simple mock for res.render
  app.use((req, res, next) => {
    res.render = (view, locals) => res.json({ view, locals });
    next();
  });
  
  app.use('/', routes);
  return app;
}

describe('Routes', () => {
  let app;
  let db;

  beforeEach(async () => {
    app = createTestApp();
    db = await initializeTestDb();
  });

  afterEach(async () => {
    if (db) {
      await db.close();
    }
  });

  test('GET / should return 200', async () => {
    const response = await request(app).get('/');
    expect(response.status).toBe(200);
    expect(response.body.view).toBe('home');
  });

  test('POST /recipes should create a new recipe', async () => {
    const newRecipe = {
      title: 'New Test Recipe',
      ingredients: 'New test ingredients',
      method: 'New test method'
    };

    const response = await request(app)
      .post('/recipes')
      .send(newRecipe);

    expect(response.status).toBe(302); // Redirect status
    expect(response.headers.location).toBe('/recipes');

    // Verify recipe was created
    const recipe = await db.get('SELECT * FROM recipes WHERE title = ?', [newRecipe.title]);
    expect(recipe).toBeDefined();
    expect(recipe.title).toBe(newRecipe.title);
  });

  test('recipe creation and editing support exact, case-insensitive tag filtering', async () => {
    const recipe = { title: 'Salad', ingredients: 'Lettuce', method: 'Toss' };
    const created = await request(app).post('/recipes').type('form')
      .send({ ...recipe, tags: ' Quick, vegan, QUICK, ,' });
    expect(created.status).toBe(302);
    const { id, tags } = await db.get('SELECT id, tags FROM recipes WHERE title = ?', [recipe.title]);
    expect(tags).toBe('quick, vegan');
    await db.run("INSERT INTO recipes (title, tags) VALUES ('Dip', 'non-vegan')");

    const filtered = await request(app).get('/recipes').query({ tag: ' VEGAN ' });
    expect(filtered.status).toBe(200);
    expect(filtered.body.view).toBe('recipes');
    expect(filtered.body.locals.recipes.map(row => row.title)).toEqual(['Salad']);
    const partial = await request(app).get('/recipes').query({ tag: 'veg' });
    expect(partial.body.locals.recipes).toEqual([]);

    const updated = await request(app).post(`/recipes/${id}/edit`).type('form')
      .send({ ...recipe, tags: 'dinner, family meal' });
    expect(updated.headers.location).toBe(`/recipes/${id}`);
    const detail = await request(app).get(`/recipes/${id}`);
    expect(detail.body.locals.recipe.tags).toBe('dinner, family meal');
    const filteredAfterEdit = await request(app).get('/recipes').query({ tag: 'Family Meal' });
    expect(filteredAfterEdit.body.locals.recipes.map(row => row.title)).toEqual(['Salad']);
    const unfiltered = await request(app).get('/recipes');
    expect(unfiltered.body.locals.recipes).toHaveLength(2);
  });

  test('line breaks in tags are treated as spaces on import and in filters', async () => {
    const imported = await request(app).post('/recipes/import').send([
      { title: 'Soup', tags: 'Family\r\nMeal, family meal, Weeknight\n Dinner' }
    ]);
    expect(imported.status).toBe(201);
    const exported = await request(app).get('/recipes/export');
    expect(exported.body[0].tags).toBe('family meal, weeknight dinner');

    for (const tag of ['family meal', 'Family\nMeal', 'weeknight dinner']) {
      const filtered = await request(app).get('/recipes').query({ tag });
      expect(filtered.body.locals.recipes.map(row => row.title)).toEqual(['Soup']);
    }
  });

  test('import and filtering preserve long runs of horizontal whitespace inside tags', async () => {
    const tag = `family${' '.repeat(32000)}meal`;
    const imported = await request(app).post('/recipes/import').send([{ title: 'Soup', tags: tag }]);
    expect(imported.status).toBe(201);
    expect((await request(app).get('/recipes/export')).body[0].tags).toBe(tag);

    const filterTag = 'weeknight' + ' '.repeat(1000) + 'dinner';
    await request(app).post('/recipes/import').send([{ title: 'Stew', tags: filterTag }]);
    const filtered = await request(app).get('/recipes').query({ tag: filterTag });
    expect(filtered.body.locals.recipes.map(row => row.title)).toEqual(['Stew']);
  });

  test('collection routes create a collection and add or remove membership', async () => {
    const first = await db.run("INSERT INTO recipes (title) VALUES ('Soup')");
    const second = await db.run("INSERT INTO recipes (title) VALUES ('Toast')");
    const blank = await request(app).post('/collections').type('form').send({ name: '  ' });
    expect(blank.status).toBe(400);
    const created = await request(app).post('/collections').type('form').send({ name: ' Lunch ' });
    expect(created.status).toBe(302);
    const path = created.headers.location;

    const index = await request(app).get('/collections');
    expect(index.body.view).toBe('collections');
    expect(index.body.locals.collections).toEqual([{ id: 1, name: 'Lunch' }]);

    const empty = await request(app).get(path);
    expect(empty.body.view).toBe('collection');
    expect(empty.body.locals.recipes).toEqual([]);
    expect(empty.body.locals.availableRecipes.map(row => row.id)).toEqual([first.lastID, second.lastID]);

    for (let i = 0; i < 2; i++) {
      const added = await request(app).post(`${path}/recipes`).type('form').send({ recipeId: first.lastID });
      expect(added.headers.location).toBe(path);
    }
    const updated = await request(app).get(path);
    expect(updated.body.locals.recipes.map(row => row.title)).toEqual(['Soup']);
    expect(updated.body.locals.availableRecipes).toEqual([{ id: second.lastID, title: 'Toast' }]);

    const removed = await request(app).post(`${path}/recipes/${first.lastID}/remove`);
    expect(removed.headers.location).toBe(path);
    expect((await request(app).get(path)).body.locals.recipes).toEqual([]);
    expect(await db.get('SELECT title FROM recipes WHERE id = ?', [first.lastID])).toEqual({ title: 'Soup' });

    expect((await request(app).post(`${path}/recipes`).send({ recipeId: 999 })).status).toBe(404);
    expect((await request(app).get('/collections/999')).status).toBe(404);
  });

  test('exports all recipes or only collection members as importable JSON', async () => {
    const first = await db.run("INSERT INTO recipes (title, description, tags) VALUES ('Soup', 'Hot soup', 'lunch')");
    await db.run("INSERT INTO recipes (title) VALUES ('Toast')");
    const { lastID } = await db.run("INSERT INTO collections (name) VALUES ('Lunch')");
    await db.run('INSERT INTO collection_recipes (collection_id, recipe_id) VALUES (?, ?)', [lastID, first.lastID]);

    const all = await request(app).get('/recipes/export');
    expect(all.status).toBe(200);
    expect(all.headers['content-type']).toMatch(/^application\/json/);
    expect(all.headers['content-disposition']).toContain('recipes.json');
    expect(all.body.map(row => row.title)).toEqual(['Soup', 'Toast']);

    const collection = await request(app).get(`/collections/${lastID}/export`);
    expect(collection.status).toBe(200);
    expect(collection.headers['content-disposition']).toContain(`collection-${lastID}.json`);
    expect(collection.body).toEqual([all.body[0]]);
    expect((await request(app).get('/collections/999/export')).status).toBe(404);

    const imported = await request(app).post('/recipes/import').send(collection.body);
    expect(imported.status).toBe(201);
    expect(imported.body).toEqual({ imported: 1 });
    const rows = await db.all("SELECT * FROM recipes WHERE title = 'Soup' ORDER BY id");
    expect(rows).toHaveLength(2);
    expect(rows[1]).toEqual({ ...rows[0], id: expect.any(Number) });
    expect(rows[1].id).not.toBe(rows[0].id);
    expect(await db.all('SELECT recipe_id FROM collection_recipes')).toEqual([{ recipe_id: first.lastID }]);
  });

  test('the import form accepts valid JSON and reports malformed JSON', async () => {
    expect((await request(app).get('/recipes/import')).body.view).toBe('import');
    const invalid = await request(app).post('/recipes/import').type('form').send({ json: '[{' });
    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual({ view: 'import', locals: { error: 'Enter valid JSON.', json: '[{' } });

    const json = JSON.stringify([{ title: 'Pancakes', tags: ' Quick, breakfast ' }, { title: 'Oatmeal' }]);
    const imported = await request(app).post('/recipes/import').type('form').send({ json });
    expect(imported.headers.location).toBe('/recipes');
    expect(await db.all('SELECT title, tags FROM recipes ORDER BY id')).toEqual([
      { title: 'Pancakes', tags: 'quick, breakfast' },
      { title: 'Oatmeal', tags: '' }
    ]);
  });

  test('startup seeding leaves imported recipe text unchanged', async () => {
    const recipe = { title: 'Round Trip', ingredients: 'Oil, salt', method: 'Stir. Cook' };
    expect((await request(app).post('/recipes/import').send([recipe])).status).toBe(201);
    await createInitialRecords(db);
    expect((await request(app).get('/recipes/export')).body).toEqual([expect.objectContaining(recipe)]);
  });

  test('the API and form can import an export larger than the default body limit', async () => {
    const ingredients = 'x'.repeat(105000);
    await db.run('INSERT INTO recipes (title, ingredients) VALUES (?, ?)', ['Large recipe', ingredients]);
    const exported = await request(app).get('/recipes/export');
    expect(Buffer.byteLength(exported.text)).toBeGreaterThan(100 * 1024);

    const api = await request(app).post('/recipes/import').send(exported.body);
    expect(api.status).toBe(201);
    const form = await request(app).post('/recipes/import').type('form').send({ json: exported.text });
    expect(form.status).toBe(302);
    expect(await db.get('SELECT COUNT(*) AS count FROM recipes WHERE ingredients = ?', [ingredients]))
      .toEqual({ count: 3 });

    const ordinary = await request(app).post('/recipes').send({ title: 'Large recipe', ingredients });
    expect(ordinary.status).toBe(413);
  });

  test('a recipe with an existing blank title round-trips without changing the title', async () => {
    const title = '  ';
    const created = await request(app).post('/recipes').type('form').send({ title, ingredients: 'Oil', method: 'Mix' });
    expect(created.status).toBe(302);
    const exported = await request(app).get('/recipes/export');
    expect((await request(app).post('/recipes/import').send(exported.body)).status).toBe(201);
    expect(await db.all('SELECT title FROM recipes ORDER BY id')).toEqual([{ title }, { title }]);
  });

  test('multiline import titles stay readable when saved from the single-line edit form', async () => {
    const imported = await request(app).post('/recipes/import').send([
      { title: 'Family\r\nSoup\nRecipe' }, { title: '\r\n' }
    ]);
    expect(imported.status).toBe(201);
    const exported = await request(app).get('/recipes/export');
    const [recipe, blank] = exported.body;
    expect(recipe.title).toBe('Family Soup Recipe');
    expect(blank.title).toBe(' ');

    const edited = await request(app).post(`/recipes/${recipe.id}/edit`).type('form')
      .send({ title: recipe.title, ingredients: '', method: '' });
    expect(edited.status).toBe(302);
    const detail = await request(app).get(`/recipes/${recipe.id}`);
    expect(detail.body.locals.recipe.title).toBe('Family Soup Recipe');
  });

  test('a title-only recipe imports with empty editable ingredients and method', async () => {
    expect((await request(app).post('/recipes/import').send([{ title: 'Oatmeal' }])).status).toBe(201);
    const { id } = await db.get("SELECT id FROM recipes WHERE title = 'Oatmeal'");
    const beforeEdit = await request(app).get(`/recipes/${id}`);
    expect(beforeEdit.body.locals.recipe).toMatchObject({ ingredients: '', method: '' });

    const edited = await request(app).post(`/recipes/${id}/edit`).type('form')
      .send({ title: 'Rolled Oatmeal', ingredients: '', method: '' });
    expect(edited.status).toBe(302);
    const afterEdit = await request(app).get(`/recipes/${id}`);
    expect(afterEdit.body.locals.recipe).toMatchObject({ title: 'Rolled Oatmeal', ingredients: '', method: '' });
  });

  test('invalid JSON imports reject the whole batch', async () => {
    const wrongShape = await request(app).post('/recipes/import').send({ title: 'Not an array' });
    expect(wrongShape.status).toBe(400);
    const invalidTitle = await request(app).post('/recipes/import').send([{ title: 'Valid' }, { title: null }]);
    expect(invalidTitle.status).toBe(400);
    expect(invalidTitle.body.error).toMatch(/Recipe 2/);
    const invalidTags = await request(app).post('/recipes/import').send([{ title: 'Valid', tags: [] }]);
    expect(invalidTags.status).toBe(400);
    expect(await db.all('SELECT * FROM recipes')).toEqual([]);
  });
});