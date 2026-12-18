# Recipe App

This is a small, purposefully-incomplete recipe app intended to be used in some Copilot workshops. 

- Built with Node.js, Express, Handlebars, and Sqlite.
- Scafholds a database with seed data on first launch.
- Handles the creation, listing, and editing of recipes.

Some ideas of what to add:

- A `/recipes/random` endpoint to select a random recipe.
- A way to delete recipes within the web application.
- A way to search recipes.
- Support for multiple units of measurement on recipes. 

## Requirements

**Right click the following Codespaces button to open your Codespace in a new tab:**

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://github.com/codespaces/new?hide_repo_select=true&ref=main&repo=1026168589)

You can also run locally with the help of Dev Containers. If you want to run outside of a container, the setup should be the following commands in your terminal:

```bash
npm install
npm start
```
Visit `http://localhost:3000` to start managing your recipes.

## Collections, tags, and recipe transfer

- Open **Collections** from the navigation to create a named collection and manage its recipes. Removing a recipe from a collection does not delete the recipe.
- Add comma-separated tags when creating or editing a recipe. Filter by one exact tag from the recipe list or with `GET /recipes?tag=dinner`. Tags are matched case-insensitively.
- Download a JSON array of recipes from `GET /recipes/export` or `GET /collections/:id/export`. Collection exports contain only the recipes in that collection.
- Paste an exported array into the **Import JSON** form or send it as an `application/json` request to `POST /recipes/import`. Each entry needs a non-empty `title`; `description`, `ingredients`, `method`, and comma-separated `tags` are optional text fields. Imports append new recipes with new IDs and do not restore collection membership.

## License

This project is licensed under the terms of the MIT open source license. Please refer to [MIT](https://github.com/github-samples/node-recipe-app/blob/main/LICENSE) for the full terms.

## Support & Contributions

There is no support for this repository. It will periodically be updated as the needs for workshops where it is used evolves. We do not currently accept contributions. 
