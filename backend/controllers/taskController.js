const Task = require('../models/Task');

// @desc    Get all tasks
// @route   GET /api/tasks
const getTasks = async (req, res) => {
  try {
    const filter = {};
    if (req.query.status && req.query.status !== 'All') {
      filter.status = req.query.status.toLowerCase();
    }

    // The task list only needs task fields. Notes are available through their
    // dedicated endpoint, avoiding an N+1 query and oversized dashboard payload.
    const tasks = await Task.find(filter)
      .select('_id title description status createdAt updatedAt')
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({
      success: true,
      count: tasks.length,
      tasks
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create a task
// @route   POST /api/tasks
const createTask = async (req, res) => {
  try {
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';

    if (!title) {
      return res.status(400).json({ success: false, message: 'Task title is required' });
    }

    const task = await Task.create({ title, description });
    res.status(201).json(task);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ success: false, message: 'A task with this title already exists' });
    }
    res.status(400).json({ success: false, message: err.message });
  }
};

// @desc    Update a task
// @route   PUT /api/tasks/:id
const updateTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    if (typeof req.body.status !== 'undefined') task.status = req.body.status;
    if (typeof req.body.title === 'string') task.title = req.body.title.trim();
    if (typeof req.body.description === 'string') task.description = req.body.description.trim();

    await task.save();
    res.status(200).json(task);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'A task with this title already exists' });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ success: false, message: error.message });
    }
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete a task
// @route   DELETE /api/tasks/:id
const deleteTask = async (req, res) => {
  try {
    const task = await Task.findByIdAndDelete(req.params.id);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    res.status(200).json({ success: true, id: req.params.id, message: 'Deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getTasks,
  createTask,
  updateTask,
  deleteTask
};
