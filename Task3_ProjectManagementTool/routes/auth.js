const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const makeToken = user =>
  jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });

router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password)
      return res.status(400).json({ message: 'All fields are required' });

    const hash = await bcrypt.hash(String(password), 10);
    const user = await User.create({ name, email, password: hash });
    res.status(201).json({ token: makeToken(user), name: user.name });
  } catch (err) {
    console.log('REGISTER ERROR:', err.message);
    const message = err.code === 11000 ? 'Email already registered' : 'Registration failed';
    res.status(400).json({ message, error: err.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: String(email).toLowerCase() });
    if (!user || !(await bcrypt.compare(String(password), user.password)))
      return res.status(400).json({ message: 'Invalid email or password' });

    res.json({ token: makeToken(user), name: user.name });
  } catch (err) {
    console.log('LOGIN ERROR:', err.message);
    res.status(500).json({ message: 'Login failed', error: err.message });
  }
});

module.exports = router;