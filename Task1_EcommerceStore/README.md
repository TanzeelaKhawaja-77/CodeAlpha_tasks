# CodeAlpha_EcommerceStore

Simple e-commerce store built for the CodeAlpha Full Stack Development Internship (Task 1).

## Tech stack
- Frontend: HTML, CSS, JavaScript
- Backend: Node.js, Express.js
- Database: SQLite (better-sqlite3)

## Features
- Product listing with product images
- Search box and category filter
- Product details page
- Shopping cart (saved in the browser)
- User registration, login and logout (passwords hashed with bcrypt, session cookies)
- Order processing with delivery address, stock check and order confirmation
- Order history with order status (Pending, Shipped, Delivered)
- Product reviews and star ratings
- Wishlist
- Admin pages: add, edit and delete products, and update order status

## How to run
1. Install Node.js
2. Run `npm install`
3. Run `node server.js`
4. Open http://localhost:3001

The database file and sample products are created automatically on first run.

## Admin
The admin account is set by `ADMIN_EMAIL` in `server.js`. Register an account with that email, log in, and use the Admin link in the header (`/admin.html`, `/manage.html`, `/manage-orders.html`).

## Project structure
- `server.js` - Express server, API routes and database
- `public/` - frontend pages, `app.js`, `style.css` and `images/`