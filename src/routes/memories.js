const express = require('express')
const jwt = require('jsonwebtoken')
const pool = require('../db')

const router = express.Router()

// Auth check
function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1]
  if (!token) return res.status(401).json({ error: 'No token' })
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET)
    next()
  } catch { return res.status(401).json({ error: 'Invalid token' }) }
}

// GET all memories - Timeline
router.get('/', auth, async (req, res) => {
  const result = await pool.query(
    'SELECT * FROM memories WHERE user_id = $1 ORDER BY date DESC, created_at DESC',
    [parseInt(req.user.id)]  )
  res.json(result.rows)
})

// GET single memory
router.get('/:id', auth, async (req, res) => {
  const result = await pool.query('SELECT * FROM memories WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id])
  if (result.rows.length === 0) return res.status(404).json({ error: 'Not found' })
  res.json(result.rows[0])
})

// CREATE memory - FIXED: image_url added
router.post('/', auth, async (req, res) => {
  const { title, description, location, date, phase, image_url } = req.body
  const result = await pool.query(
    'INSERT INTO memories (user_id, title, description, location, date, phase, image_url) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *',
    [req.user.id, title, description || null, location || null, date || null, phase || 'dating', image_url || null]
  )
  res.json(result.rows[0])
})

// DELETE memory
router.delete('/:id', auth, async (req, res) => {
  await pool.query('DELETE FROM memories WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id])
  res.json({ ok: true })
})

module.exports = router