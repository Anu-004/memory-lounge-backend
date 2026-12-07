const { Pool } = require('pg')
require('dotenv').config()

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

pool.on('connect', () => console.log('✅ DB Connected - vault'))
pool.on('error', (err) => console.error('DB Error', err))

module.exports = pool