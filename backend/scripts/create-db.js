const { Client } = require('pg');

async function createDatabase() {
  const client = new Client({
    host: process.env.PGHOST || 'localhost',
    port: process.env.PGPORT || 5432,
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || 'Bhagyesh@585412',
  });

  try {
    await client.connect();
    await client.query('CREATE DATABASE railway_dss');
    console.log('Database railway_dss created successfully');
  } catch (err) {
    if (err.code === '42P04') { // 42P04 is the error code for "database already exists"
      console.log('Database railway_dss already exists');
    } else {
      console.error('Error creating database:', err);
      throw err;
    }
  } finally {
    await client.end();
  }
}

createDatabase().catch(console.error);