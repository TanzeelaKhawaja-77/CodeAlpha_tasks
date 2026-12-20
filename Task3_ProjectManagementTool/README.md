# Project Management Tool

A Trello-style collaborative project management web app built as "Task 3" of the CodeAlpha Full Stack Development Internship.

## Features

- User registration and login (JWT authentication, passwords hashed with bcryptjs)
- Create group projects and add members by email
- Task board with "To Do", "Doing" and "Done" columns
- Assign tasks to project members
- Comments on tasks
- Real-time updates and notifications (Socket.io)

## Tech Stack

- **Frontend:** HTML, CSS, JavaScript (vanilla)
- **Backend:** Node.js, Express.js
- **Database:** MongoDB (Mongoose)
- **Authentication:** JSON Web Tokens (jsonwebtoken), bcryptjs
- **Real-time:** Socket.io

## Project Structure

```
Task3_ProjectManagementTool/
├── server.js          # Express + Socket.io server, database connection
├── package.json
├── middleware/        # Express middleware
├── models/            # Mongoose models: User, Project, Task, Comment
├── routes/            # API routes: auth, projects, tasks
└── public/            # Frontend
    ├── index.html     # Login and register page
    ├── projects.html  # Projects list page
    ├── board.html     # Task board page
    ├── auth.js
    ├── projects.js
    ├── board.js
    └── style.css
```

## Setup

1. Install [Node.js](https://nodejs.org) and [MongoDB](https://www.mongodb.com/try/download/community) (or use a free MongoDB Atlas cluster).
2. Open a terminal in the project folder and install dependencies:

   ```
   npm install
   ```

3. Create a `.env` file in the project folder with the following values:

   ```
   PORT=5000
   MONGO_URI=mongodb://127.0.0.1:27017/project_management_tool
   JWT_SECRET=replace_this_with_a_long_random_secret
   ```

4. Start the server:

   ```
   npm start
   ```

5. Open your browser and go to: **http://localhost:5000**

## How to Use

1. Register a new account and log in.
2. Create a project and add team members by their email.
3. Open the project board and add tasks to the **To Do** column.
4. Move tasks between columns, assign them to members and add comments.
5. Open the board in two browsers to see real-time updates.

## Author

Tanzeela Shaheen - CodeAlpha Full Stack Development Intern

---

Built as part of the [CodeAlpha](https://www.codealpha.tech) internship program.