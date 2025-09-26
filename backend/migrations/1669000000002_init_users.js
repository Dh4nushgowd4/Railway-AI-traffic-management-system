/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function(knex) {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(50) UNIQUE NOT NULL,
      email VARCHAR(100) UNIQUE,
      password VARCHAR(100) NOT NULL,
      employee_id VARCHAR(50) UNIQUE,
      role VARCHAR(20) DEFAULT 'user',
      first_name VARCHAR(50),
      last_name VARCHAR(50),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );

    -- Insert default admin user (password: admin123)
    INSERT INTO users (username, email, password, role, employee_id, first_name, last_name)
    VALUES (
      'admin',
      'admin@railway-dss.com',
      '$2a$10$rY8jKTKvSYiKDm1vbCZZ8.iQxzh1TXNEHhvBMJY.IRn.DR.2wFKZq',
      'admin',
      'EMP001',
      'System',
      'Admin'
    );

    -- Insert test user (password: user123)
    INSERT INTO users (username, email, password, role, employee_id, first_name, last_name)
    VALUES (
      'testuser',
      'test@railway-dss.com',
      '$2a$10$kn5bJ8Yk9M42GsQn6gYFEu.uGcCWQYr1U8D6HJBhCwc3xYYq/dOs6',
      'user',
      'EMP002',
      'Test',
      'User'
    );
  `);
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function(knex) {
  return knex.schema.dropTableIfExists('users');
};