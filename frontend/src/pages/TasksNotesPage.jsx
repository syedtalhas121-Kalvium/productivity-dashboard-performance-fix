import { useEffect, useRef, useState } from 'react';
import TaskList from '../components/TaskList';

const API_URL = 'http://localhost:5000/api/tasks';

const TasksNotesPage = () => {
  const [tasks, setTasks] = useState([]);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [lastAction, setLastAction] = useState('None');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const tasksRef = useRef(tasks);

  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  const fetchTasks = async () => {
    try {
      const res = await fetch(API_URL);
      if (!res.ok) throw new Error(`Unable to load tasks (${res.status})`);
      const data = await res.json();
      setTasks(Array.isArray(data.tasks) ? data.tasks : []);
    } catch (err) {
      console.error(err);
      setLastAction('Unable to load tasks');
    }
  };

  useEffect(() => {
    fetchTasks();
  }, []);

  const handleAddTask = async (event) => {
    event.preventDefault();
    const title = newTaskTitle.trim();
    if (!title || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Unable to add task');

      setTasks(previousTasks => [...previousTasks, data]);
      setNewTaskTitle('');
      setLastAction('Added task');
    } catch (err) {
      console.error(err);
      setLastAction(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (id) => {
    const task = tasksRef.current.find(item => item._id === id);
    if (!task) return;

    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    try {
      const res = await fetch(`${API_URL}/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Unable to update task');

      setTasks(previousTasks => previousTasks.map(item => item._id === id ? data : item));
      setLastAction(nextStatus === 'completed' ? 'Marked task completed' : 'Marked task pending');
    } catch (err) {
      console.error(err);
      setLastAction(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!id) return;

    try {
      const res = await fetch(`${API_URL}/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Unable to delete task');

      setTasks(previousTasks => previousTasks.filter(task => task._id !== id));
      setLastAction('Deleted task');
    } catch (err) {
      console.error(err);
      setLastAction(err.message);
    }
  };

  useEffect(() => {
    const timer = setInterval(() => {
      console.log('Auto-log: Current task count is', tasksRef.current.length);
    }, 5000);

    return () => clearInterval(timer);
  }, []);

  return (
    <div>
      <h2>Tasks & Notes Management</h2>
      <p>Last Action: {lastAction}</p>

      <div className="card">
        <h3>Add New Task</h3>
        <form onSubmit={handleAddTask}>
          <input
            type="text"
            placeholder="Task Title"
            value={newTaskTitle}
            onChange={event => setNewTaskTitle(event.target.value)}
          />
          <button type="submit" disabled={isSubmitting || !newTaskTitle.trim()}>
            {isSubmitting ? 'Adding…' : 'Add Task'}
          </button>
        </form>
      </div>

      <TaskList
        tasks={tasks}
        onToggleStatus={handleToggleStatus}
        onDelete={handleDelete}
      />
    </div>
  );
};

export default TasksNotesPage;
