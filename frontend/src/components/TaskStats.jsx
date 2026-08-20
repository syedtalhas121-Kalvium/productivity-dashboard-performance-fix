import { useEffect, useState } from 'react';

const TaskStats = ({ refreshTrigger = 0 }) => {
  const [stats, setStats] = useState({ total: 0, completed: 0, pending: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const fetchStats = async () => {
      try {
        const res = await fetch('http://localhost:5000/api/tasks');
        if (!res.ok) throw new Error(`Unable to load statistics (${res.status})`);
        const data = await res.json();
        const tasks = Array.isArray(data.tasks) ? data.tasks : [];

        if (isMounted) {
          setStats({
            total: tasks.length,
            completed: tasks.filter(task => task.status === 'completed').length,
            pending: tasks.filter(task => task.status === 'pending').length
          });
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchStats();
    return () => { isMounted = false; };
  }, [refreshTrigger]);

  if (loading) return <div>Loading Stats...</div>;

  return (
    <div className="stats-grid">
      <div className="stat-box">
        <h3>Total Tasks</h3>
        <h2>{stats.total}</h2>
      </div>
      <div className="stat-box">
        <h3>Completed</h3>
        <h2>{stats.completed}</h2>
      </div>
      <div className="stat-box">
        <h3>Pending</h3>
        <h2>{stats.pending}</h2>
      </div>
    </div>
  );
};

export default TaskStats;
