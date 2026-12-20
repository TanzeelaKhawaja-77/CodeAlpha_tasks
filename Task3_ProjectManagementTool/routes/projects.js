const router = require('express').Router();
const auth = require('../middleware/auth');
const Project = require('../models/Project');
const User = require('../models/User');

// Create a new project
router.post('/', auth, async (req, res) => {
  try {
    const { title, description } = req.body;
    if (!title) return res.status(400).json({ message: 'Title is required' });

    const project = await Project.create({
      title,
      description,
      owner: req.userId,
      members: [req.userId]
    });
    res.status(201).json(project);
  } catch (err) {
    console.log('CREATE PROJECT ERROR:', err.message);
    res.status(500).json({ message: 'Could not create project', error: err.message });
  }
});

// List all projects where the user is a member
router.get('/', auth, async (req, res) => {
  try {
    const projects = await Project.find({ members: req.userId })
      .populate('members', 'name email')
      .sort({ createdAt: -1 });
    res.json(projects);
  } catch (err) {
    console.log('LIST PROJECTS ERROR:', err.message);
    res.status(500).json({ message: 'Could not load projects', error: err.message });
  }
});

// Add a member by email (only the owner can do this)
router.post('/:id/members', auth, async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: 'Project not found' });
    if (String(project.owner) !== req.userId)
      return res.status(403).json({ message: 'Only the owner can add members' });

    const user = await User.findOne({ email: String(req.body.email).toLowerCase() });
    if (!user) return res.status(404).json({ message: 'No user with this email' });

    if (!project.members.some(m => String(m) === String(user._id))) {
      project.members.push(user._id);
      await project.save();
    }
    res.json(project);
  } catch (err) {
    console.log('ADD MEMBER ERROR:', err.message);
    res.status(500).json({ message: 'Could not add member', error: err.message });
  }
});

module.exports = router;