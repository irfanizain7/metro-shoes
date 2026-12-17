# Metro Shoes

E-commerce web application for a footwear and leather goods retailer selling to Pakistan (PKR) and the United Kingdom (GBP). Built for Pearson BTEC HND Computing, Unit 22 Application Development.

## Stack

- Backend: Django 6.1, Django REST Framework (token authentication), PostgreSQL
- Frontend: React, TypeScript, Vite, Tailwind CSS

## What it does

- Catalogue with category pages, product pop-up, sizes and colours, live stock
- Region and currency handling (PKR / GBP), VAT and sales tax, delivery rules
- Bag saved in the browser, checkout with address validation, promo codes and a sandbox card gateway
- Order workflow: confirm with the customer, pick and pack, dispatch with courier and tracking, delivery, returns and refunds
- Staff console for order handlers and warehouse staff (Dashboard, Orders, Stock) with role-based actions
- Stock integrity: reserved and sold quantities, row locking, movement history
- Simulated email and SMS notifications (written to `backend/notifications.log`)
- Error logging to the database, with a file fallback

## Run it locally

Requirements: Python 3.12+, Node.js, PostgreSQL.

1. Create an empty PostgreSQL database called `metroshoes`.
2. Copy `.env.example` to `backend/.env` and fill in the database name, user, password, host and port. Never commit this file.
3. Backend (from the `backend` folder, with a virtual environment active):
   ```
   pip install django djangorestframework django-cors-headers psycopg2-binary python-dotenv
   python manage.py migrate
   python manage.py seed
   python manage.py seed_promos
   python manage.py seed_staff
   python manage.py createsuperuser
   python manage.py runserver
   ```
   The API runs at http://127.0.0.1:8000
4. Frontend (from the project root, in a second terminal):
   ```
   npm install --legacy-peer-deps
   npm run dev
   ```
   The site runs at http://localhost:3000

## Demo accounts (demonstration only)

- Staff: `handler@metroshoes.local`, `warehouse@metroshoes.local`, `admin@metroshoes.local`. The password is set in `seed_staff`.
- Customers register through the site (the email is the username).
- Promo codes: `WELCOME10`, `FLAT500`, `OLD2025` (expired), `SOON` (not yet valid).
- Sandbox cards: `4242 4242 4242 4242` succeeds, `4000 0000 0000 0002` is declined.

## Tests

From the `backend` folder: `python manage.py test` (54 automated tests covering pricing, stock locking, the order workflow, staff permissions and error handling).

## Not implemented

Wishlist, order amendments, printable pick lists, real email and SMS delivery, live exchange-rate refresh, HTTPS and a hosted deployment. See the evaluation in the report for the full requirements table.
