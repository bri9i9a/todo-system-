Eco Productivity Dashboard Upgrade
=================================

This version upgrades the original task management system into a fuller productivity dashboard while keeping it lightweight and suitable for low-resource environments.

Added modules:
1. Dashboard summary cards
   - Total tasks
   - Completed tasks
   - Pending tasks
   - Overdue tasks
   - Tasks due today
   - High-priority tasks

2. Task management improvements
   - Priority levels
   - Due dates
   - Categories
   - Edit task title
   - Drag-and-drop status changes
   - Search and filters

3. Mini calendar
   - Monthly deadline overview
   - Tasks displayed inside due-date cells
   - Upcoming deadline panel

4. Quick notes
   - Local notes stored in browser localStorage
   - Useful for lightweight planning without increasing database load

5. Pomodoro focus timer
   - 25-minute work timer
   - 5-minute break timer
   - Local focus session counter

6. Reports and analytics
   - Task status distribution
   - Priority distribution
   - Category distribution
   - Productivity summary

7. Export and print tools
   - CSV export
   - Print-friendly report layout

8. Eco settings
   - Dark/light mode
   - Eco mode to reduce animations and shadows
   - Reset local dashboard tools

How to run:
1. Install Node.js.
2. Start MySQL using XAMPP or another MySQL server.
3. Create database: todo_app
4. Import database_upgrade.sql in phpMyAdmin, or let server.js create missing tables automatically.
5. Run:
   npm install
   node server.js
6. Open:
   http://localhost:5000

Note:
The notes and timer tools are stored locally in the browser to keep the application eco-efficient and reduce server/database complexity.
