import 'dotenv/config';
import { createApp } from './app.ts';
import { runMigrations, seedInitialData } from './db/migrate.ts';

runMigrations();
seedInitialData();

const port = Number(process.env.API_PORT || process.env.PORT || 3001);
const app = createApp();

app.listen(port, '0.0.0.0', () => {
  console.log(`Technical Evaluator Management API listening on http://localhost:${port}`);
});
