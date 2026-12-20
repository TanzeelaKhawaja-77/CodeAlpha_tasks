const router = require('express').Router();
const auth = require('../middleware/auth');
const Project = require('../models/Project');
const Task = require('../models/Task');
const Comment = require('../models/Comment');

// Helper: returns the project only if the user is a member
async function getProjectIfMember(projectId, userId) {
  const project = await Project.findById(projectId);
  if (!project) return null;
  return project.members.some(m => String(m) === String(userId)) ? project : null;
}

// Helper: send a notification to one user (not to yourself)
function notify(req, userId, message) {
  if (!userId || String(userId) === String(req.userId)) return;
  req.app.get('io').to('user:' + userId).emit('notification', { message });
}

// Create a task in a project
router.post('/', auth, async (req, res) => {
  try {
    const { title, description, projectId, assignedTo } = req.body;
    if (!title || !projectId)
      return res.status(400).json({ message: 'Title and projectId are required' });

    const project = await getProjectIfMember(projectId, req.userId);
    if (!project) return res.status(403).json({ message: 'Not a member of this project' });

    if (assignedTo && !project.members.some(m => String(m) === String(assignedTo)))
      return res.status(400).json({ message: 'Assignee must be a project member' });

    const task = await Task.create({ title, description, project: projectId, assignedTo });

    req.app.get('io').to('project:' + projectId).emit('tasks-changed');
    notify(req, assignedTo, `New task assigned to you: ${title}`);

    res.status(201).json(task);
  } catch (err) {
    console.log('CREATE TASK ERROR:', err.message);
    res.status(500).json({ message: 'Could not create task', error: err.message });
  }
});

// List tasks of a project
router.get('/project/:projectId', auth, async (req, res) => {
  try {
    const project = await getProjectIfMember(req.params.projectId, req.userId);
    if (!project) return res.status(403).json({ message: 'Not a member of this project' });

    const tasks = await Task.find({ project: req.params.projectId })
      .populate('assignedTo', 'name email')
      .sort({ createdAt: 1 });
    res.json(tasks);
  } catch (err) {
    console.log('LIST TASKS ERROR:', err.message);
    res.status(500).json({ message: 'Could not load tasks', error: err.message });
  }
});

// Update a task (status, title, assignee)
router.put('/:id', auth, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });

    const project = await getProjectIfMember(task.project, req.userId);
    if (!project) return res.status(403).json({ message: 'Not a member of this project' });

    const { title, description, status, assignedTo } = req.body;
    const oldAssignee = String(task.assignedTo || '');

    if (title !== undefined) task.title = title;
    if (description !== undefined) task.description = description;
    if (status !== undefined) task.status = status;
    if (assignedTo !== undefined) {
      if (assignedTo && !project.members.some(m => String(m) === String(assignedTo)))
        return res.status(400).json({ message: 'Assignee must be a project member' });
      task.assignedTo = assignedTo || undefined;
    }
    await task.save();

    req.app.get('io').to('project:' + task.project).emit('tasks-changed');
    if (assignedTo && String(assignedTo) !== oldAssignee) {
      notify(req, assignedTo, `Task assigned to you: ${task.title}`);
    }

    res.json(task);
  } catch (err) {
    console.log('UPDATE TASK ERROR:', err.message);
    res.status(500).json({ message: 'Could not update task', error: err.message });
  }
});

// Add a comment to a task
router.post('/:id/comments', auth, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });

    const project = await getProjectIfMember(task.project, req.userId);
    if (!project) return res.status(403).json({ message: 'Not a member of this project' });

    if (!req.body.text) return res.status(400).json({ message: 'Comment text is required' });

    const comment = await Comment.create({
      text: req.body.text,
      task: task._id,
      author: req.userId
    });

    req.app.get('io').to('project:' + task.project).emit('comments-changed', { taskId: String(task._id) });
    notify(req, task.assignedTo, `New comment on your task: ${task.title}`);

    res.status(201).json(comment);
  } catch (err) {
    console.log('ADD COMMENT ERROR:', err.message);
    res.status(500).json({ message: 'Could not add comment', error: err.message });
  }
});

// List comments of a task
router.get('/:id/comments', auth, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });

    const project = await getProjectIfMember(task.project, req.userId);
    if (!project) return res.status(403).json({ message: 'Not a member of this project' });

    const comments = await Comment.find({ task: task._id })
      .populate('author', 'name')
      .sort({ createdAt: 1 });
    res.json(comments);
  } catch (err) {
    console.log('LIST COMMENTS ERROR:', err.message);
    res.status(500).json({ message: 'Could not load comments', error: err.message });
  }
});

module.exports = router;