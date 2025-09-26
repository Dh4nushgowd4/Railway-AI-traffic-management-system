/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function(knex) {
  // Load and execute stations schema SQL
  return knex.raw(
    require('fs')
      .readFileSync(require('path').join(__dirname, 'sql', '1669000000000_init_stations.sql'))
      .toString()
  );
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function(knex) {
  return knex.schema.dropTableIfExists('stations');
};