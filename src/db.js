import 'dotenv/config'
import pg from 'pg'

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 })
pool.on('error', err => console.error('Database connection lost:', err.message))

export const query = async (text, params) => (await pool.query(text, params)).rows
