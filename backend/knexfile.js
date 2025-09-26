module.exports = {
  development: {
    client: 'postgresql',
    connection: {
      host: process.env.DB_HOST || 'localhost',
      port: process.env.PGPORT || 5432,
      database: process.env.DB_NAME || 'railway_dss',
      user: process.env.PGUSER || 'postgres',
      password: process.env.PGPASSWORD || 'Bhagyesh@585412'
    },
    migrations: {
      directory: './migrations'
    }
  }
};