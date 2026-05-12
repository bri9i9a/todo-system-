Eco Dashboard Upgrade Summary
=============================

This version upgrades the original To-Do application into a lightweight eco-dashboard while keeping the system simple and low-resource.

Main changes:
1. Dashboard summary cards: total tasks, completed tasks, pending tasks, and overdue tasks.
2. Completion progress bar and today's task counter.
3. Task priority support: low, medium, and high.
4. Due date support for deadline tracking.
5. Category support with a simple category creation tool.
6. Search and filters by task status and priority.
7. Reminder panel for upcoming deadlines.
8. Recent activity panel based on the task_history table.
9. Improved dark/light theme and an Eco Mode that reduces animations and visual effects.
10. Backend schema upgrade with users, tasks, categories, task_history, notifications, and user_sessions.
11. database_upgrade.sql included for manual database setup if needed.

How to run:
1. Import database_upgrade.sql into MySQL or allow server.js to create/upgrade the tables automatically.
2. Start the server using: npm start
3. Open auth.html to register/login, then use index.html for the dashboard.

Note:
The dashboard keeps the project thesis-friendly by adding useful functionality without heavy frameworks or unnecessary complexity.
