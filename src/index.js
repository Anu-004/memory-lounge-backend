const express = require('express')
const cors = require('cors')
require('dotenv').config()

const authRoutes = require('./routes/auth')

const app = express()
app.use(cors())
app.use(express.json())

const memoriesRoutes = require('./routes/memories')
const playlistRoutes=require('./routes/playlists')
app.use('/playlists', playlistRoutes)

app.use('/memories', memoriesRoutes)

app.use('/auth', authRoutes)
app.use('/snaps', require('./routes/snaps'))
app.get('/test', (req, res) => res.json({ msg: 'Backend working 🔥' }))

const PORT = process.env.PORT || 5000
app.listen(PORT, () => console.log(`Backend running on http://localhost:${PORT}`))