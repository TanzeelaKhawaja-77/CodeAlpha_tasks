const express = require('express');
const path = require('path');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');

const db = new Database(path.join(__dirname, 'store.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    price REAL NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    total REAL NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    price REAL NOT NULL
  );
  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY,
    product_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    rating INTEGER NOT NULL,
    comment TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (product_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS wishlist (
    user_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    PRIMARY KEY (user_id, product_id)
  );
`);

const count = db.prepare('SELECT COUNT(*) AS n FROM products').get().n;
if (count === 0) {
  const add = db.prepare(
    'INSERT INTO products (name, description, price, stock) VALUES (?, ?, ?, ?)'
  );
  add.run('Black Tea', 'Strong and malty. 100 g tin.', 9.0, 50);
  add.run('Green Tea', 'Light and fresh. 100 g tin.', 11.0, 40);
  add.run('Teapot', 'Cast iron, holds 800 ml.', 48.0, 10);
}

// ---- Product images ----
const cols = db.prepare('PRAGMA table_info(products)').all();
if (!cols.some(c => c.name === 'image')) {
  db.exec('ALTER TABLE products ADD COLUMN image TEXT');
}

const setImage = db.prepare('UPDATE products SET image = ? WHERE name = ? AND image IS NULL');
setImage.run('/images/black-tea.jpg', 'Black Tea');
setImage.run('/images/green-tea.jpg', 'Green Tea');
setImage.run('/images/teapot.jpg', 'Teapot');

// ---- Product categories ----
const cols2 = db.prepare('PRAGMA table_info(products)').all();
if (!cols2.some(c => c.name === 'category')) {
  db.exec('ALTER TABLE products ADD COLUMN category TEXT');
}

const setCategory = db.prepare('UPDATE products SET category = ? WHERE name = ? AND category IS NULL');
setCategory.run('Tea', 'Black Tea');
setCategory.run('Tea', 'Green Tea');
setCategory.run('Teaware', 'Teapot');

// ---- Order delivery address and status ----
const orderCols = db.prepare('PRAGMA table_info(orders)').all();
if (!orderCols.some(c => c.name === 'address')) {
  db.exec('ALTER TABLE orders ADD COLUMN address TEXT');
}
if (!orderCols.some(c => c.name === 'status')) {
  db.exec("ALTER TABLE orders ADD COLUMN status TEXT NOT NULL DEFAULT 'Pending'");
}

const STATUSES = ['Pending', 'Shipped', 'Delivered'];

const app = express();
const publicDir = path.join(__dirname, 'public');

app.use(express.json());
app.use(session({
  secret: 'change-this-secret',
  resave: false,
  saveUninitialized: false
}));
app.use(express.static(publicDir));

// ---- Login check and admin check ----
const ADMIN_EMAIL = 'test2@gmail.com';

function requireLogin(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Please log in first.' });
  }
  next();
}

function requireAdmin(req, res, next) {
  const u = req.session.userId &&
    db.prepare('SELECT email FROM users WHERE id = ?').get(req.session.userId);

  if (!u || u.email !== ADMIN_EMAIL) {
    return res.status(403).json({ error: 'Admin only.' });
  }
  next();
}

// ---- Products ----
app.get('/api/products', (req, res) => {
  const q = '%' + (req.query.q || '').trim() + '%';
  const category = req.query.category || '';

  const products = category
    ? db.prepare('SELECT * FROM products WHERE (name LIKE ? OR description LIKE ?) AND category = ?')
        .all(q, q, category)
    : db.prepare('SELECT * FROM products WHERE name LIKE ? OR description LIKE ?')
        .all(q, q);

  res.json(products);
});

app.get('/api/categories', (req, res) => {
  const rows = db.prepare('SELECT DISTINCT category FROM products WHERE category IS NOT NULL').all();
  res.json(rows.map(r => r.category));
});

app.get('/api/products/:id', (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) {
    return res.status(404).json({ error: 'Product not found.' });
  }
  res.json(product);
});

// ---- Reviews: list ----
app.get('/api/products/:id/reviews', (req, res) => {
  const reviews = db.prepare(`
    SELECT r.rating, r.comment, r.created_at, u.name
    FROM reviews r
    JOIN users u ON u.id = r.user_id
    WHERE r.product_id = ?
    ORDER BY r.id DESC
  `).all(req.params.id);

  const average = reviews.length
    ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
    : 0;

  res.json({ reviews, average, count: reviews.length });
});

// ---- Reviews: add or update my review ----
app.post('/api/products/:id/reviews', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Please log in to write a review.' });
  }

  const product = db.prepare('SELECT id FROM products WHERE id = ?').get(req.params.id);
  if (!product) {
    return res.status(404).json({ error: 'Product not found.' });
  }

  const rating = parseInt(req.body.rating, 10);
  if (!(rating >= 1 && rating <= 5)) {
    return res.status(400).json({ error: 'Choose a rating from 1 to 5.' });
  }

  const comment = (req.body.comment || '').trim().slice(0, 500);

  db.prepare(`
    INSERT INTO reviews (product_id, user_id, rating, comment)
    VALUES (?, ?, ?, ?)
    ON CONFLICT (product_id, user_id)
    DO UPDATE SET rating = excluded.rating,
                  comment = excluded.comment,
                  created_at = CURRENT_TIMESTAMP
  `).run(req.params.id, req.session.userId, rating, comment);

  res.json({ ok: true });
});

// ---- Wishlist: my saved products ----
app.get('/api/wishlist', requireLogin, (req, res) => {
  const products = db.prepare(`
    SELECT p.*
    FROM wishlist w
    JOIN products p ON p.id = w.product_id
    WHERE w.user_id = ?
    ORDER BY p.name
  `).all(req.session.userId);

  res.json(products);
});

// ---- Wishlist: add ----
app.post('/api/wishlist/:id', requireLogin, (req, res) => {
  const product = db.prepare('SELECT id FROM products WHERE id = ?').get(req.params.id);
  if (!product) {
    return res.status(404).json({ error: 'Product not found.' });
  }

  db.prepare('INSERT OR IGNORE INTO wishlist (user_id, product_id) VALUES (?, ?)')
    .run(req.session.userId, req.params.id);

  res.json({ ok: true });
});

// ---- Wishlist: remove ----
app.delete('/api/wishlist/:id', requireLogin, (req, res) => {
  db.prepare('DELETE FROM wishlist WHERE user_id = ? AND product_id = ?')
    .run(req.session.userId, req.params.id);

  res.json({ ok: true });
});

// ---- Register ----
app.post('/api/register', (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password || password.length < 6) {
    return res.status(400).json({ error: 'Enter a name, an email and a password of at least 6 characters.' });
  }

  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase());
  if (exists) {
    return res.status(409).json({ error: 'That email is already registered.' });
  }

  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare('INSERT INTO users (name, email, password) VALUES (?, ?, ?)')
    .run(name, email.toLowerCase(), hash);

  req.session.userId = info.lastInsertRowid;
  res.json({ id: info.lastInsertRowid, name });
});

// ---- Login ----
app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get((email || '').toLowerCase());

  if (!user || !bcrypt.compareSync(password || '', user.password)) {
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  }

  req.session.userId = user.id;
  res.json({ id: user.id, name: user.name });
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
  const user = db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(req.session.userId);
  if (!user) return res.json(null);
  res.json({ ...user, isAdmin: user.email === ADMIN_EMAIL });
});

// ---- Place an order ----
app.post('/api/orders', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Please log in first.' });
  }

  const items = req.body.items;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Your cart is empty.' });
  }

  const address = (req.body.address || '').trim();
  if (!address) {
    return res.status(400).json({ error: 'Enter a delivery address.' });
  }

  try {
    const placeOrder = db.transaction(() => {
      let total = 0;

      const lines = items.map(i => {
        const p = db.prepare('SELECT * FROM products WHERE id = ?').get(i.id);
        const qty = parseInt(i.qty, 10);
        if (!p || !(qty > 0)) throw new Error('Invalid item in cart.');
        if (p.stock < qty) throw new Error(`Only ${p.stock} of ${p.name} left in stock.`);
        total += p.price * qty;
        return { p, qty };
      });

      const order = db.prepare('INSERT INTO orders (user_id, total, address) VALUES (?, ?, ?)')
        .run(req.session.userId, total, address);

      for (const { p, qty } of lines) {
        db.prepare('INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)')
          .run(order.lastInsertRowid, p.id, qty, p.price);
        db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(qty, p.id);
      }

      return order.lastInsertRowid;
    });

    res.json({ orderId: placeOrder() });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// ---- My orders ----
app.get('/api/orders', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Please log in first.' });
  }

  const orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC')
    .all(req.session.userId);

  const itemsQuery = db.prepare(`
    SELECT oi.quantity, oi.price, p.name
    FROM order_items oi
    JOIN products p ON p.id = oi.product_id
    WHERE oi.order_id = ?
  `);

  res.json(orders.map(o => ({ ...o, items: itemsQuery.all(o.id) })));
});

// ---- Admin: add a product ----
app.post('/api/admin/products', requireAdmin, (req, res) => {
  const { name, description, price, stock, category, image } = req.body;
  const p = Number(price);
  const s = parseInt(stock, 10);
  const img = (image || '').trim();

  if (!name || !name.trim() || String(price).trim() === '' || !(p >= 0) || !(s >= 0)) {
    return res.status(400).json({ error: 'Enter a name, a price and a stock number.' });
  }
  if (img && !img.startsWith('/images/')) {
    return res.status(400).json({ error: 'Image path must start with /images/' });
  }

  const info = db.prepare(
    'INSERT INTO products (name, description, price, stock, category, image) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    name.trim(),
    (description || '').trim(),
    p,
    s,
    (category || '').trim() || null,
    img || null
  );

  res.json({ id: info.lastInsertRowid });
});

// ---- Admin: edit a product ----
app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
  const { name, description, price, stock, category, image } = req.body;
  const p = Number(price);
  const s = parseInt(stock, 10);
  const img = (image || '').trim();

  if (!name || !name.trim() || String(price).trim() === '' || !(p >= 0) || !(s >= 0)) {
    return res.status(400).json({ error: 'Enter a name, a price and a stock number.' });
  }
  if (img && !img.startsWith('/images/')) {
    return res.status(400).json({ error: 'Image path must start with /images/' });
  }

  const info = db.prepare(
    'UPDATE products SET name = ?, description = ?, price = ?, stock = ?, category = ?, image = ? WHERE id = ?'
  ).run(
    name.trim(),
    (description || '').trim(),
    p,
    s,
    (category || '').trim() || null,
    img || null,
    req.params.id
  );

  if (info.changes === 0) {
    return res.status(404).json({ error: 'Product not found.' });
  }
  res.json({ ok: true });
});

// ---- Admin: delete a product ----
app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
  const used = db.prepare('SELECT 1 FROM order_items WHERE product_id = ?').get(req.params.id);
  if (used) {
    return res.status(409).json({
      error: 'This product is in past orders, so it cannot be deleted. Set its stock to 0 instead.'
    });
  }

  db.prepare('DELETE FROM reviews WHERE product_id = ?').run(req.params.id);
  db.prepare('DELETE FROM wishlist WHERE product_id = ?').run(req.params.id);
  const info = db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Product not found.' });
  }
  res.json({ ok: true });
});

// ---- Admin: all orders ----
app.get('/api/admin/orders', requireAdmin, (req, res) => {
  const orders = db.prepare(`
    SELECT o.*, u.name AS customer, u.email AS customer_email
    FROM orders o
    JOIN users u ON u.id = o.user_id
    ORDER BY o.id DESC
  `).all();

  const itemsQuery = db.prepare(`
    SELECT oi.quantity, oi.price, p.name
    FROM order_items oi
    JOIN products p ON p.id = oi.product_id
    WHERE oi.order_id = ?
  `);

  res.json(orders.map(o => ({ ...o, items: itemsQuery.all(o.id) })));
});

// ---- Admin: change an order's status ----
app.put('/api/admin/orders/:id/status', requireAdmin, (req, res) => {
  const status = req.body.status;
  if (!STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Status must be Pending, Shipped or Delivered.' });
  }

  const info = db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, req.params.id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Order not found.' });
  }
  res.json({ ok: true });
});

app.listen(3001, () => {
  console.log('Server running at http://localhost:3001');
});