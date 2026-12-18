const request = require('supertest');
const express = require('express');
const routes = require('../src/routes');
const { initializeTestDb } = require('./test-database');

// Mock the database module to use test database
jest.mock('../src/database', () => ({
  getDbConnection: () => require('./test-database').getTestDbConnection()
}));

// Simple app setup for testing
function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  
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

  test('GET /recipes?q= filters recipes by title', async () => {
    await db.run('INSERT INTO recipes (title, ingredients, method) VALUES (?, ?, ?)', ['Banana Bread', 'Bananas', 'Bake']);
    await db.run('INSERT INTO recipes (title, ingredients, method) VALUES (?, ?, ?)', ['Greek Salad', 'Feta', 'Toss']);

    const response = await request(app).get('/recipes?q=bread');

    expect(response.status).toBe(200);
    expect(response.body.view).toBe('recipes');
    expect(response.body.locals.q).toBe('bread');
    expect(response.body.locals.recipes).toHaveLength(1);
    expect(response.body.locals.recipes[0].title).toBe('Banana Bread');
  });

  test('POST /recipes/:id/rate records a rating and shows the average', async () => {
    const { lastID } = await db.run('INSERT INTO recipes (title, ingredients, method) VALUES (?, ?, ?)', ['Risotto', 'Rice', 'Stir']);

    const rate = await request(app).post(`/recipes/${lastID}/rate`).send({ stars: 5 });
    expect(rate.status).toBe(302);
    expect(rate.headers.location).toBe(`/recipes/${lastID}`);

    await request(app).post(`/recipes/${lastID}/rate`).send({ stars: 3 });

    const response = await request(app).get(`/recipes/${lastID}`);
    expect(response.body.locals.rating).toEqual({ average: 4, count: 2 });
  });
});
