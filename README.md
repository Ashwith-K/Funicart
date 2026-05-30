# FurniCart

FurniCart is a full-stack furniture shopping web application with a React frontend and an Express backend.

This version runs **without MongoDB**. Product data is loaded directly from `backend/allproducts.json`, and user/order/contact data is handled in local in-memory storage while the backend server is running.

## Tech Stack

- Frontend: React, React Router, Axios, MUI
- Backend: Node.js, Express, CORS, Dotenv
- Payments: Razorpay (with local mock fallback when keys are missing)

## Project Structure

```text
FurniCart/
  backend/
    allproducts.json
    index.js
    package.json
  frontend/
    public/
    src/
    package.json
```

## Prerequisites

- Node.js 18+ (Node 20 recommended)
- npm 9+

## Setup

### 1) Clone and open project

```bash
git clone https://github.com/<your-username>/<your-repo>.git
cd FurniCart
```

### 2) Install dependencies

```bash
cd backend
npm install
cd ../frontend
npm install
```

### 3) Configure environment

Frontend environment file:

- File: `frontend/.env`
- Required:

```env
REACT_APP_API_URL=http://localhost:5000
```

Backend environment file (optional for payment gateway):

- File: `backend/.env`
- Optional keys:

```env
KEY_ID=your_razorpay_key_id
KEY_SECRET=your_razorpay_key_secret
PORT=5000
```

If `KEY_ID` and `KEY_SECRET` are not provided, the app uses a local mock payment flow so checkout can still proceed during development.

## Run Locally

Open two terminals.

### Terminal 1: Start backend

```bash
cd backend
npm start
```

Expected logs include:

- Loaded products count from `allproducts.json`
- Server started at port 5000

### Terminal 2: Start frontend

```bash
cd frontend
npm start
```

Default frontend URL:

- http://localhost:3000

If port 3000 is busy, React will ask to run on another port (for example, 3001).

## API Endpoints

Base URL: `http://localhost:5000`

- `GET /` - API info
- `GET /api/products` - all products from JSON
- `GET /api/products/:id` - product details by id
- `GET /api/orders?email=<user@email.com>` - orders for a customer email
- `POST /api/orders` - create an order
- `POST /api/payment/create-order` - create Razorpay order or mock order
- `POST /api/payment/verify-payment` - verify payment and mark order as paid
- `POST /api/signup` - create local user (in-memory)
- `POST /api/login` - login local user (in-memory)
- `POST /api/contact` - save contact message (in-memory)

## Important Notes

- No MongoDB is required.
- Products are persistent because they come from `allproducts.json`.
- Orders, users, and contact messages are in-memory only and reset when backend restarts.

## Available Scripts

### Backend (`backend/package.json`)

- `npm start` - start backend API server
- `npm test` - placeholder test command

### Frontend (`frontend/package.json`)

- `npm start` - start React dev server
- `npm run build` - create production build
- `npm test` - run frontend tests

## Common Troubleshooting

### Backend not reachable

- Ensure backend is running on port 5000.
- Confirm frontend `.env` has `REACT_APP_API_URL=http://localhost:5000`.
- Restart frontend after changing `.env`.

### Port already in use

- Stop process using the port, or run app on another port when prompted.

### Payment flow fails

- For real Razorpay flow, set `KEY_ID` and `KEY_SECRET` in `backend/.env`.
- Without keys, the app uses a local mock payment fallback.

## Future Improvements

- Persist users/orders/contact messages to local JSON files or a database.
- Add authentication tokens and password hashing.
- Add backend validation and automated tests.
- Add CI workflow for lint/test/build.

## License

This project is currently unlicensed. Add a LICENSE file before public distribution.
