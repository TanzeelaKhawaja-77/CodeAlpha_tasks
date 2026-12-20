# Mini Social - Social Media Platform

A simple social media web app built as "Task 2"of the CodeAlpha Full Stack Development Internship.

## Features

- User registration, login and logout (passwords hashed with bcryptjs)
- User profiles with an editable bio
- Create, edit and delete your own posts
- Comments on posts
- Like and unlike posts
- Follow and unfollow users
- Two feeds: **All posts** and **Following**
- Search users by username
- View followers and following lists

## Tech Stack

- Frontend: HTML, CSS, JavaScript (vanilla)
- Backend:Node.js, Express.js
- Database:SQLite (better-sqlite3)
- Authentication: express-session, bcryptjs

## Project Structure

```
Task2_SocialMedia/
├── Server.js          # Express server, API routes and database setup
├── package.json
└── public/
    ├── index.html     # Main feed page
    ├── login.html     # Login and register page
    ├── profile.html   # User profile page
    ├── app.js         # Shared helpers and auth logic
    ├── feed.js        # Feed, posts, comments and likes
    ├── profile.js     # Profile, follow and user lists
    └── style.css      # Styling
```

## How to Run

1. Make sure [Node.js](https://nodejs.org) is installed.
2. Open a terminal in the project folder and install dependencies:

   ```
   npm install
   ```

3. Start the server:

   ```
   npm start
   ```

4. Open your browser and go to: **http://localhost:3002**

The SQLite database file (`social.db`) is created automatically on the first run.

## Author

Tanzeela Shaheen- CodeAlpha Full Stack Development Intern

---

Built as part of the [CodeAlpha](https://www.codealpha.tech) internship program.