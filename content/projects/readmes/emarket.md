<!-- Snapshot of dhruvagrawat/eMarket-main@main:readme.md, 2026-12-10. Regenerate with: node scripts/snapshot-readmes.mjs emarket -->
# eMarket: e-commerce store (MERN)

A full-stack online store: product catalogue, cart and Razorpay checkout for shoppers,
and an admin dashboard with sales charts and printable invoices.

## Features

- Product pages with ratings, reviews and image carousels
- Cart, checkout and online payment with Razorpay
- Accounts with JWT auth and password reset by email
- Admin: manage products and orders, sales charts (Recharts), PDF invoices (jsPDF)
- Product images on Cloudinary

## Stack

| Layer | Tech |
| --- | --- |
| Frontend | React, Redux Toolkit + redux-persist, Material UI, Recharts, jsPDF |
| Backend | Node.js, Express, Mongoose (MongoDB), JWT, Nodemailer |
| Services | Cloudinary, Razorpay |

## Run locally

```bash
npm install && (cd frontend && npm install)
# create a .env with the variables below
npm run dev                 # API (nodemon Backend/server.js)
cd frontend && npm start    # React app
```

```
API_KEY=
API_SECRET=
CLOUD_NAME=
COOKIE_EXPIRES=
DB_URI=
JWT_SECRET=
KEY_ID=
KEY_SECRET=
MAIL_HOST=
MAIL_PASS=
MAIL_PORT=
MAIL_SERVICE=
MAIL_USER=
NODE_ENV=
PORT=
```
