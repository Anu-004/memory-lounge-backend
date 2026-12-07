const express = require('express')
const jwt = require('jsonwebtoken')
const pool = require('../db')
const router = express.Router()

function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1]
  if (!token) return res.status(401).json({ error: 'No token' })
  try { req.user = jwt.verify(token, process.env.JWT_SECRET); next() }
  catch { return res.status(401).json({ error: 'Invalid token' }) }
}

// GET - 24hrs ku munnadi ulla snaps mattum
router.get('/', auth, async (req, res) => {
  const result = await pool.query(
    'SELECT * FROM snaps WHERE user_id=$1 AND expires_at > NOW() ORDER BY created_at DESC',
    [parseInt(req.user.id)]  )
  res.json(result.rows)
})

// CREATE
router.post('/', auth, async (req, res) => {
  const { caption, image_url } = req.body
  const result = await pool.query(
    'INSERT INTO snaps (user_id, caption, image_url) VALUES ($1,$2,$3) RETURNING *',
    [req.user.id, caption || null, image_url || 'https://picsum.photos/400/500']
  )
  res.json(result.rows[0])
})

// DELETE
router.delete('/:id', auth, async (req, res) => {
  await pool.query('DELETE FROM snaps WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id])
  res.json({ ok: true })
})

module.exports = router