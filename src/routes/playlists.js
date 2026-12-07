const express = require('express')
const jwt = require('jsonwebtoken')
const pool = require('../db')
const yts = require('yt-search')
const router = express.Router()
// const { Ytdl, Quality } = require('@distube/ytdl-core')
// const yt = new Ytdl()

function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1]
  if (!token) return res.status(401).json({ error: 'No token' })
  try { req.user = jwt.verify(token, process.env.JWT_SECRET); next() }
  catch { return res.status(401).json({ error: 'Invalid token' }) }
}

// Folders
router.get('/folders', auth, async (req, res) => {
  const r = await pool.query('SELECT * FROM playlist_folders WHERE user_id=$1 ORDER BY id', [parseInt(req.user.id)])
  res.json(r.rows)
})
router.post('/folders', auth, async (req, res) => {
  const { name, emoji } = req.body
  const r = await pool.query('INSERT INTO playlist_folders (user_id, name, emoji) VALUES ($1,$2,$3) RETURNING *', [parseInt(req.user.id), name, emoji || '🎵'])
  res.json(r.rows[0])
})
router.delete('/folders/:id', auth, async (req, res) => {
  await pool.query('DELETE FROM playlist_folders WHERE id=$1 AND user_id=$2', [req.params.id, parseInt(req.user.id)])
  res.json({ ok: true })
})

// GET /playlists/stream/:youtube_id
// router.get('/stream/:youtube_id', async (req, res) => {
//   try {
//     const id = req.params.youtube_id
//     if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) {
//       return res.status(400).json({ error: 'Invalid video id' })
//     }
//     const url = `https://www.youtube.com/watch?v=${id}`
//     const info = await yt.getInfo(url)
//     const stream = yt.download(info, {
//       quality: Quality.HighestAudio,
//       filter: { hasAudio: true, hasVideo: false }
//     })
//     res.setHeader('Content-Type', 'audio/webm')
//     stream.pipe(res)
//     stream.on('error', (err) => {
//       console.error('STREAM ERROR:', err.message)
//       if (!res.headersSent) res.status(500).json({ error: 'Stream failed' })
//       else res.end()
//     })
//   } catch (err) {
//     console.error('STREAM ERROR:', err.message)
//     res.status(500).json({ error: 'Stream failed' })
//   }
// })

// Search
router.get('/search', auth, async (req, res) => {
  try {
    const { q } = req.query
    if (!q) return res.json([])
    const result = await yts(q)
    const songs = result.videos.slice(0, 10).map(v => ({
      videoId: v.videoId,
      title: v.title,
      channelTitle: v.author?.name || '',
      thumbnail: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
      duration: v.duration?.timestamp || ''
    }))
    res.json(songs)
  } catch (e) { console.log(e); res.json([]) }
})

// Import - RSS Feed
router.post('/import', auth, async (req, res) => {
  try {
    const { url, folder_id } = req.body
    if (!url) return res.status(400).json({ error: 'Link required' })
    const match = url.match(/[?&]list=([a-zA-Z0-9_-]+)/)
    if (!match) return res.status(400).json({ error: 'Invalid playlist link' })
    const playlistId = match[1]
    const feedUrl = `https://www.youtube.com/feeds/videos.xml?playlist_id=${playlistId}`
    const response = await fetch(feedUrl)
    if (!response.ok) return res.status(400).json({ error: 'Playlist not found / Private' })
    const xml = await response.text()
    const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)]
    if (!entries.length) return res.status(400).json({ error: 'Playlist empty / Private' })
    let count = 0
    for (const [, entry] of entries) {
      const idMatch = entry.match(/<yt:videoId>(.*?)<\/yt:videoId>/)
      const titleMatch = entry.match(/<title>(.*?)<\/title>/)
      const authorMatch = entry.match(/<name>(.*?)<\/name>/)
      if (!idMatch) continue
      const videoId = idMatch[1]
      const title = titleMatch ? titleMatch[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'") : 'Unknown Song'
      const artist = authorMatch ? authorMatch[1] : ''
      await pool.query(
        'INSERT INTO playlist_songs (added_by, folder_id, youtube_id, title, artist, thumbnail_url) VALUES ($1,$2,$3,$4,$5,$6)',
        [parseInt(req.user.id), folder_id || null, videoId, title, artist, `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`]
      )
      count++
    }
    res.json({ ok: true, count })
  } catch (e) { console.log(e); res.status(400).json({ error: 'Import failed' }) }
})

router.get('/', auth, async (req, res) => {
  const { folder_id } = req.query
  let q = `SELECT ps.*, m.title as memory_title FROM playlist_songs ps LEFT JOIN memories m ON m.id=ps.memory_id WHERE ps.added_by=$1`
  let params = [parseInt(req.user.id)]
  if (folder_id) { q += ` AND ps.folder_id=$2`; params.push(folder_id) }
  q += ` ORDER BY ps.created_at DESC`
  const result = await pool.query(q, params)
  res.json(result.rows)
})

router.post('/', auth, async (req, res) => {
  const { youtube_id, title, artist, thumbnail_url, folder_id } = req.body
  if (!youtube_id) return res.status(400).json({ error: 'Song required' })
  const result = await pool.query(
    'INSERT INTO playlist_songs (added_by, folder_id, youtube_id, title, artist, thumbnail_url) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
    [parseInt(req.user.id), folder_id || null, youtube_id, title, artist || null, thumbnail_url || null]
  )
  res.json(result.rows[0])
})

router.delete('/:id', auth, async (req, res) => {
  await pool.query('DELETE FROM playlist_songs WHERE id=$1 AND added_by=$2', [req.params.id, parseInt(req.user.id)])
  res.json({ ok: true })
})

// Suggestions - YouTube/Google maari type pannumbodhe keezha varum
router.get('/suggest', auth, async (req, res) => {
  try {
    const { q } = req.query
    if (!q || q.length < 2) return res.json([])
    const result = await yts(q)
    const suggestions = result.videos.slice(0, 6).map(v => v.title)
    res.json([...new Set(suggestions)])
  } catch { res.json([]) }
})

// Bulk Move / Copy - Select All + Checkbox ku
router.post('/bulk-move', auth, async (req, res) => {
  const { ids, target_folder_id, mode } = req.body // mode: 'move' | 'copy'
  if (!ids?.length) return res.json({ ok: true })
  if (mode === 'copy') {
    for (const id of ids) {
      await pool.query(
        `INSERT INTO playlist_songs (added_by, folder_id, youtube_id, title, artist, thumbnail_url)
         SELECT added_by, $2, youtube_id, title, artist, thumbnail_url FROM playlist_songs WHERE id=$1 AND added_by=$3`,
        [id, target_folder_id, parseInt(req.user.id)]
      )
    }
  } else {
    await pool.query(
      `UPDATE playlist_songs SET folder_id=$1 WHERE id = ANY($2::uuid[]) AND added_by=$3`,
      [target_folder_id, ids, parseInt(req.user.id)]
    )
  }
  res.json({ ok: true })
})

// Bulk Delete - Select All ku
router.post('/bulk-delete', auth, async (req, res) => {
  const { ids } = req.body
  if (!ids?.length) return res.json({ ok: true })
  await pool.query(`DELETE FROM playlist_songs WHERE id = ANY($1::uuid[]) AND added_by=$2`, [ids, parseInt(req.user.id)])
  res.json({ ok: true })
})

// Single Song - Move / Copy - Card la 3-dot menu ku
router.post('/:id/move', auth, async (req, res) => {
  const { target_folder_id, mode } = req.body
  if (mode === 'copy') {
    await pool.query(
      `INSERT INTO playlist_songs (added_by, folder_id, youtube_id, title, artist, thumbnail_url)
       SELECT added_by, $2, youtube_id, title, artist, thumbnail_url FROM playlist_songs WHERE id=$1 AND added_by=$3`,
      [req.params.id, target_folder_id, parseInt(req.user.id)]
    )
  } else {
    await pool.query(`UPDATE playlist_songs SET folder_id=$1 WHERE id=$2 AND added_by=$3`, [target_folder_id, req.params.id, parseInt(req.user.id)])
  }
  res.json({ ok: true })
})

module.exports = router




