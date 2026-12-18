const { getTestDbConnection, initializeTestDb } = require('./test-database');
const { getDbConnection } = require('../src/database/connection');
const { createTables } = require('../src/database/schema');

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
      `);
      await createTables(legacyDb);
      await createTables(legacyDb);
      expect(await legacyDb.get('SELECT * FROM recipes')).toMatchObject({
        id: 1, title: 'Legacy recipe', ingredients: 'Flour', tags: ''
      });
    } finally {
      await legacyDb.close();
    }
  });
});
