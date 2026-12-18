const { getTestDbConnection, initializeTestDb } = require('./test-database');
const { getDbConnection } = require('../src/database/connection');
const { createTables } = require('../src/database/schema');
const { importRecipes } = require('../src/database/queries');

describe('Database Operations', () => {
  let db;

  beforeEach(async () => {
    db = await initializeTestDb();
  });

  afterEach(async () => {
    if (db) {
      await db.close();
    }
  });

  test('should create recipes table', async () => {
    const tableInfo = await db.all("SELECT name FROM sqlite_master WHERE type='table' AND name='recipes'");
    expect(tableInfo).toHaveLength(1);
    expect(tableInfo[0].name).toBe('recipes');
  });

  test('should insert a new recipe', async () => {
    const title = 'Test Recipe';
    const ingredients = 'Test ingredients';
    const method = 'Test method';

    await db.run('INSERT INTO recipes (title, ingredients, method) VALUES (?, ?, ?)', 
      [title, ingredients, method]);

    const recipe = await db.get('SELECT * FROM recipes WHERE title = ?', [title]);
    expect(recipe).toBeDefined();
    expect(recipe.title).toBe(title);
    expect(recipe.ingredients).toBe(ingredients);
    expect(recipe.method).toBe(method);
  });

  test('should add tags to an existing database without losing recipes', async () => {
    const legacyDb = await getDbConnection(':memory:');
    try {
      await legacyDb.exec(`
        CREATE TABLE recipes (
          id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          title TEXT NOT NULL,
          description TEXT,
          ingredients TEXT,
          method TEXT
        );
        INSERT INTO recipes (title, ingredients) VALUES ('Legacy recipe', 'Flour');
        INSERT INTO recipes (title, ingredients, method) VALUES
          ('Legacy soup', 'Oil, salt', 'Stir. Cook'),
          ('Legacy without ingredients', NULL, 'Serve');
      `);
      await createTables(legacyDb);
      const imported = {
        title: 'Imported soup', description: null, ingredients: 'Oil, salt', method: 'Stir. Cook', tags: ''
      };
      await importRecipes(legacyDb, [imported]);
      await legacyDb.run('INSERT INTO recipes (title, ingredients, method) VALUES (?, ?, ?)',
        ['New soup', 'Oil, salt', 'Stir. Cook']);
      await createTables(legacyDb);
      expect(await legacyDb.get('SELECT * FROM recipes')).toMatchObject({
        id: 1, title: 'Legacy recipe', ingredients: 'Flour', tags: ''
      });
      expect(await legacyDb.get("SELECT * FROM recipes WHERE title = 'Legacy soup'")).toMatchObject({
        ingredients: 'Oil\nsalt', method: 'Stir.\nCook.', tags: ''
      });
      expect(await legacyDb.get("SELECT * FROM recipes WHERE title = 'Legacy without ingredients'")).toMatchObject({
        ingredients: null, method: 'Serve.'
      });
      expect(await legacyDb.get("SELECT * FROM recipes WHERE title = 'Imported soup'")).toMatchObject(imported);
      expect(await legacyDb.get("SELECT * FROM recipes WHERE title = 'New soup'")).toMatchObject({
        ingredients: 'Oil, salt', method: 'Stir. Cook'
      });
    } finally {
      await legacyDb.close();
    }
  });
});
