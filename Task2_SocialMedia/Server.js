const express = require('express');
const path = require('path');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');

const db = new Database(path.join(__dirname, 'social.db'));
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    bio TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    content TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    content TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS likes (
    user_id INTEGER NOT NULL REFERENCES users(id),
    post_id INTEGER NOT NULL REFERENCES posts(id),
    PRIMARY KEY (user_id, post_id)
  );

  CREATE TABLE IF NOT EXISTS follows (
    follower_id INTEGER NOT NULL REFERENCES users(id),
    following_id INTEGER NOT NULL REFERENCES users(id),
    PRIMARY KEY (follower_id, following_id)
  );
`);

const app = express();
const publicDir = path.join(__dirname, 'public');

app.use(express.json());
app.use(session({
  secret: 'change-this-secret',
  resave: false,
  saveUninitialized: false
}));
app.use(express.static(publicDir));

function requireLogin(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Please log in first.' });
  }
  next();
}

function findUser(username) {
  return db.prepare(
    'SELECT id, username, bio FROM users WHERE username = ? COLLATE NOCASE'
  ).get(username || '');
}

// ---- Register ----
app.post('/api/register', (req, res) => {
  const username = (req.body.username || '').trim();
  const password = req.body.password || '';

  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    return res.status(400).json({ error: 'Username must be 3 to 20 letters, numbers or underscores.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const exists = db.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(username);
  if (exists) {
    return res.status(409).json({ error: 'That username is already taken.' });
  }

  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare('INSERT INTO users (username, password) VALUES (?, ?)').run(username, hash);

  req.session.userId = info.lastInsertRowid;
  res.json({ id: info.lastInsertRowid, username });
});

// ---- Login ----
app.post('/api/login', (req, res) => {
  const username = (req.body.username || '').trim();
  const password = req.body.password || '';

  const user = db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(username);
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: 'Username or password is incorrect.' });
  }

  req.session.userId = user.id;
  res.json({ id: user.id, username: user.username });
});

// ---- Logout ----
app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

// ---- Who is logged in? ----
app.get('/api/me', (req, res) => {
  if (!req.session.userId) {
    return res.json(null);
  }
  const user = db.prepare('SELECT id, username, bio FROM users WHERE id = ?').get(req.session.userId);
  res.json(user || null);
});

// ---- Edit my bio ----
app.put('/api/me/bio', requireLogin, (req, res) => {
  const bio = (req.body.bio || '').trim();
  if (bio.length > 160) {
    return res.status(400).json({ error: 'Bio can be at most 160 characters.' });
  }
  db.prepare('UPDATE users SET bio = ? WHERE id = ?').run(bio, req.session.userId);
  res.json({ ok: true });
});

// ---- Users: search (must stay above /api/users/:username) ----
app.get('/api/users/search', (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) {
    return res.json([]);
  }

  // Escape % and _ so they are searched as normal characters
  const safe = q.replace(/[\\%_]/g, c => '\\' + c);

  const users = db.prepare(`
    SELECT id, username, bio
    FROM users
    WHERE username LIKE ? ESCAPE '\\'
    ORDER BY username COLLATE NOCASE
    LIMIT 20
  `).all('%' + safe + '%');

  res.json(users);
});

// ---- Users: profile ----
app.get('/api/users/:username', (req, res) => {
  const user = findUser(req.params.username);
  if (!user) {
    return res.status(404).json({ error: 'User not found.' });
  }

  const me = req.session.userId || 0;
  const count = sql => db.prepare(sql).get(user.id).n;

  res.json({
    id: user.id,
    username: user.username,
    bio: user.bio || '',
    post_count: count('SELECT COUNT(*) AS n FROM posts WHERE user_id = ?'),
    follower_count: count('SELECT COUNT(*) AS n FROM follows WHERE following_id = ?'),
    following_count: count('SELECT COUNT(*) AS n FROM follows WHERE follower_id = ?'),
    is_me: user.id === me,
    is_following: !!db.prepare(
      'SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?'
    ).get(me, user.id)
  });
});

// ---- Users: posts of one user ----
app.get('/api/users/:username/posts', (req, res) => {
  const user = findUser(req.params.username);
  if (!user) {
    return res.status(404).json({ error: 'User not found.' });
  }

  const me = req.session.userId || 0;
  const posts = db.prepare(`
    SELECT p.id, p.content, p.created_at,
           u.id AS user_id, u.username,
           EXISTS (
             SELECT 1 FROM likes l WHERE l.user_id = ? AND l.post_id = p.id
           ) AS liked_by_me,
           (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
           (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count
    FROM posts p
    JOIN users u ON u.id = p.user_id
    WHERE p.user_id = ?
    ORDER BY p.id DESC
    LIMIT 50
  `).all(me, user.id);

  res.json(posts);
});

// ---- Users: follow or unfollow (toggle) ----
app.post('/api/users/:username/follow', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Please log in first' });
  }

  const target = findUser(req.params.username);
  if (!target) {
    return res.status(404).json({ error: 'User not found.' });
  }
  if (target.id === req.session.userId) {
    return res.status(400).json({ error: 'You cannot follow yourself.' });
  }

  const existing = db.prepare(
    'SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?'
  ).get(req.session.userId, target.id);

  if (existing) {
    db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?')
      .run(req.session.userId, target.id);
  } else {
    db.prepare('INSERT INTO follows (follower_id, following_id) VALUES (?, ?)')
      .run(req.session.userId, target.id);
  }

  const n = db.prepare('SELECT COUNT(*) AS n FROM follows WHERE following_id = ?').get(target.id).n;
  res.json({ following: !existing, follower_count: n });
});

// ---- Users: followers and following lists ----
app.get('/api/users/:username/followers', (req, res) => {
  const user = findUser(req.params.username);
  if (!user) {
    return res.status(404).json({ error: 'User not found.' });
  }

  const me = req.session.userId || 0;
  const people = db.prepare(`
    SELECT u.id, u.username, u.bio,
           EXISTS (
             SELECT 1 FROM follows f2 WHERE f2.follower_id = ? AND f2.following_id = u.id
           ) AS i_follow
    FROM follows f
    JOIN users u ON u.id = f.follower_id
    WHERE f.following_id = ?
    ORDER BY u.username COLLATE NOCASE
  `).all(me, user.id);

  res.json(people);
});

app.get('/api/users/:username/following', (req, res) => {
  const user = findUser(req.params.username);
  if (!user) {
    return res.status(404).json({ error: 'User not found.' });
  }

  const me = req.session.userId || 0;
  const people = db.prepare(`
    SELECT u.id, u.username, u.bio,
           EXISTS (
             SELECT 1 FROM follows f2 WHERE f2.follower_id = ? AND f2.following_id = u.id
           ) AS i_follow
    FROM follows f
    JOIN users u ON u.id = f.following_id
    WHERE f.follower_id = ?
    ORDER BY u.username COLLATE NOCASE
  `).all(me, user.id);

  res.json(people);
});

// ---- Create a post ----
app.post('/api/posts', requireLogin, (req, res) => {
  const content = (req.body.content || '').trim();

  if (!content) {
    return res.status(400).json({ error: 'Write something first.' });
  }
  if (content.length > 280) {
    return res.status(400).json({ error: 'A post can be at most 280 characters.' });
  }

  const info = db.prepare('INSERT INTO posts (user_id, content) VALUES (?, ?)')
    .run(req.session.userId, content);

  res.json({ id: info.lastInsertRowid });
});

// ---- Feed: all posts, or only people I follow (and my own) ----
app.get('/api/posts', (req, res) => {
  const me = req.session.userId || 0;
  const feed = req.query.feed === 'following' ? 'following' : 'all';

  if (feed === 'following' && !me) {
    return res.status(401).json({ error: 'Please log in first.' });
  }

  const base = `
    SELECT p.id, p.content, p.created_at,
           u.id AS user_id, u.username,
           EXISTS (
             SELECT 1 FROM follows f
             WHERE f.follower_id = ? AND f.following_id = p.user_id
           ) AS i_follow,
           EXISTS (
             SELECT 1 FROM likes l
             WHERE l.user_id = ? AND l.post_id = p.id
           ) AS i_liked,
           (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
           (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count
    FROM posts p
    JOIN users u ON u.id = p.user_id
  `;

  const posts = feed === 'following'
    ? db.prepare(base + `
        WHERE p.user_id = ?
           OR p.user_id IN (SELECT following_id FROM follows WHERE follower_id = ?)
        ORDER BY p.id DESC LIMIT 50
      `).all(me, me, me, me)
    : db.prepare(base + ' ORDER BY p.id DESC LIMIT 50').all(me, me);

  res.json(posts);
});

// ---- Edit my own post ----
app.put('/api/posts/:id', requireLogin, (req, res) => {
  const post = db.prepare('SELECT user_id FROM posts WHERE id = ?').get(req.params.id);
  if (!post) {
    return res.status(404).json({ error: 'Post not found.' });
  }
  if (post.user_id !== req.session.userId) {
    return res.status(403).json({ error: 'You can only edit your own posts.' });
  }

  const content = (req.body.content || '').trim();
  if (!content) {
    return res.status(400).json({ error: 'A post cannot be empty.' });
  }
  if (content.length > 280) {
    return res.status(400).json({ error: 'A post can be at most 280 characters.' });
  }

  db.prepare('UPDATE posts SET content = ? WHERE id = ?').run(content, req.params.id);
  res.json({ ok: true });
});

// ---- Delete my own post ----
app.delete('/api/posts/:id', requireLogin, (req, res) => {
  const post = db.prepare('SELECT user_id FROM posts WHERE id = ?').get(req.params.id);
  if (!post) {
    return res.status(404).json({ error: 'Post not found.' });
  }
  if (post.user_id !== req.session.userId) {
    return res.status(403).json({ error: 'You can only delete your own posts.' });
  }

  db.prepare('DELETE FROM comments WHERE post_id = ?').run(req.params.id);
  db.prepare('DELETE FROM likes WHERE post_id = ?').run(req.params.id);
  db.prepare('DELETE FROM posts WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---- Comments: list ----
app.get('/api/posts/:id/comments', (req, res) => {
  const comments = db.prepare(`
    SELECT c.id, c.post_id, c.user_id, c.content, c.created_at, u.username
    FROM comments c
    JOIN users u ON u.id = c.user_id
    WHERE c.post_id = ?
    ORDER BY c.id ASC
  `).all(req.params.id);

  res.json(comments);
});

// ---- Comments: add ----
app.post('/api/posts/:id/comments', requireLogin, (req, res) => {
  const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(req.params.id);
  if (!post) {
    return res.status(404).json({ error: 'Post not found.' });
  }

  const content = (req.body.content || '').trim();
  if (!content) {
    return res.status(400).json({ error: 'Write a comment first.' });
  }
  if (content.length > 200) {
    return res.status(400).json({ error: 'A comment can be at most 200 characters.' });
  }

  const info = db.prepare('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)')
    .run(req.params.id, req.session.userId, content);

  res.json({ id: info.lastInsertRowid });
});

// ---- Comments: delete my own ----
app.delete('/api/comments/:id', requireLogin, (req, res) => {
  const comment = db.prepare('SELECT user_id FROM comments WHERE id = ?').get(req.params.id);
  if (!comment) {
    return res.status(404).json({ error: 'Comment not found.' });
  }
  if (comment.user_id !== req.session.userId) {
    return res.status(403).json({ error: 'You can only delete your own comments.' });
  }

  db.prepare('DELETE FROM comments WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---- Likes: POST toggles (like or unlike), DELETE always unlikes ----
app.post('/api/posts/:id/like', requireLogin, (req, res) => {
  const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(req.params.id);
  if (!post) {
    return res.status(404).json({ error: 'Post not found.' });
  }

  const existing = db.prepare('SELECT 1 FROM likes WHERE user_id = ? AND post_id = ?')
    .get(req.session.userId, req.params.id);

  if (existing) {
    db.prepare('DELETE FROM likes WHERE user_id = ? AND post_id = ?')
      .run(req.session.userId, req.params.id);
  } else {
    db.prepare('INSERT INTO likes (user_id, post_id) VALUES (?, ?)')
      .run(req.session.userId, req.params.id);
  }

  const n = db.prepare('SELECT COUNT(*) AS n FROM likes WHERE post_id = ?').get(req.params.id).n;
  res.json({ liked: !existing, like_count: n });
});

app.delete('/api/posts/:id/like', requireLogin, (req, res) => {
  db.prepare('DELETE FROM likes WHERE user_id = ? AND post_id = ?')
    .run(req.session.userId, req.params.id);
  res.json({ ok: true });
});

// ---- Follow and unfollow (used by the home page buttons) ----
app.post('/api/follow/:id', requireLogin, (req, res) => {
  const target = Number(req.params.id);

  if (target === req.session.userId) {
    return res.status(400).json({ error: 'You cannot follow yourself.' });
  }
  if (!db.prepare('SELECT id FROM users WHERE id = ?').get(target)) {
    return res.status(404).json({ error: 'User not found.' });
  }

  db.prepare('INSERT OR IGNORE INTO follows (follower_id, following_id) VALUES (?, ?)')
    .run(req.session.userId, target);
  res.json({ ok: true });
});

app.delete('/api/follow/:id', requireLogin, (req, res) => {
  db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?')
    .run(req.session.userId, Number(req.params.id));
  res.json({ ok: true });
});

app.listen(3002, () => {
  console.log('Social app running at http://localhost:3002');
});