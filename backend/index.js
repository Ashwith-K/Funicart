import express from "express";
import cors from "cors";
import dotenv from "dotenv";
dotenv.config();
import Razorpay from "razorpay";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const app = express();
const PORT = process.env.PORT || 5000;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PRODUCTS_FILE = path.join(__dirname, "allproducts.json");

app.use(express.json());
app.use(cors({
  origin: [
    "http://localhost:3000"
  ],
  credentials: true
}));
app.use(express.urlencoded({ extended: true }));

const hasRazorpayKeys = Boolean(process.env.KEY_ID && process.env.KEY_SECRET);
const razorpay = hasRazorpayKeys
  ? new Razorpay({
      key_id: process.env.KEY_ID,
      key_secret: process.env.KEY_SECRET,
    })
  : null;

const users = [];
const contacts = [];
const orders = [];

function loadProducts() {
  const fileContent = fs.readFileSync(PRODUCTS_FILE, "utf-8");
  return JSON.parse(fileContent);
}

function createLocalId(prefix = "id") {
  if (crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
}

function getProductImage(product) {
  if (!Array.isArray(product.images)) {
    return product.images;
  }

  const isTable =
    product.category?.toLowerCase() === "table" ||
    product.name?.toLowerCase().startsWith("table model");

  return isTable ? product.images[1] || product.images[0] : product.images[0];
}

function normalizeProducts(products) {
  const rawProducts = products.flatMap((product) => {
    if (Array.isArray(product.products)) {
      return product.products;
    }

    return product;
  });

  return rawProducts.map((product) => ({
    _id: product._id || product.id,
    name: product.name,
    category: product.category,
    price: product.discountPrice || product.price,
    originalPrice: product.discountPrice ? product.price : undefined,
    rating: product.rating,
    images: getProductImage(product),
    stock: product.stock,
    brand: product.brand,
    material: product.material,
    color: product.color,
    dimensions: product.dimensions,
    weight: product.weight,
    isFeatured: Boolean(product.isFeatured),
    description: product.description,
  }));
}

app.get("/", async (req, res) => {
  res.send({
    app: "FurniCart API",
    endpoints: [
      "/api/products",
      "/api/products/:id",
      "/api/orders",
      "/api/orders?email=user@example.com",
      "/api/signup",
      "/api/login",
      "/api/contact",
    ],
  });
});

app.get("/api/products", async (req, res) => {
  try {
    const allProducts = loadProducts();
    res.send(normalizeProducts(allProducts));
  } catch (error) {
    res.status(500).send({ message: "Unable to load products", error: error.message });
  }
});

app.get("/api/products/:id", async (req, res) => {
  try {
    const allProducts = loadProducts();
    const product = normalizeProducts(allProducts).find(
      (item) => item._id === req.params.id
    );

    if (!product) {
      res.status(404).send({ message: "Product not found" });
      return;
    }

    res.send(product);
  } catch (error) {
    res.status(500).send({ message: "Unable to load product", error: error.message });
  }
});

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

app.get("/api/orders", async (req, res) => {
  const { email } = req.query;

  if (!email) {
    res.status(400).send({ message: "Email is required" });
    return;
  }

  try {
    const emailRegex = new RegExp(`^${escapeRegex(email)}$`, "i");
    const matchedOrders = orders
      .filter((order) => emailRegex.test(order.customer.email))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.send(matchedOrders);
  } catch (error) {
    res.status(500).send({ message: "Unable to load orders", error: error.message });
  }
});

app.post("/api/orders", async (req, res) => {
  const { customer, items } = req.body;

  if (
    !customer?.name ||
    !customer?.email ||
    !customer?.phone ||
    !customer?.address ||
    !Array.isArray(items) ||
    items.length === 0
  ) {
    res.status(400).send({ message: "Customer details and cart items are required" });
    return;
  }

  try {
    const cleanedItems = items.map((item) => ({
      productId: item._id || item.productId,
      name: item.name,
      price: Number(item.price),
      quantity: Math.max(1, Number(item.quantity || 1)),
      image: item.images || item.image,
    }));
    const total = cleanedItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

    const orderCustomer = {
      ...customer,
      email: customer.email.toLowerCase().trim(),
    };

    const order = {
      _id: createLocalId("order"),
      customer: orderCustomer,
      items: cleanedItems,
      total,
      status: "Pending",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    orders.push(order);

    res.status(201).send({
      message: "Order Created, Proceed to payment",
      orderId: order._id,
      total: order.total,
      status: order.status,
    });
  } catch (error) {
    res.status(500).send({ message: "Unable to place order", error: error.message });
  }
});

app.post("/api/payment/create-order", async (req, res) => {
  try {
    const { amount } = req.body;

    if (!amount) {
      return res.status(400).send({ message: "Amount is required" });
    }

    if (!razorpay) {
      res.send({
        id: createLocalId("mock_order"),
        amount: Math.round(Number(amount) * 100),
        currency: "INR",
        receipt: `mock_receipt_${Date.now()}`,
      });
      return;
    }

    const order = await razorpay.orders.create({
      amount: Math.round(amount * 100),
      currency: "INR",
      receipt: `rcpt_${Date.now()}`,
    });

    res.send(order);

  } catch (error) {
    res.status(500).send({
      message: "Failed to create Razorpay order",
      error: error.message,
    });
  }
});

app.post("/api/payment/verify-payment", async (req, res) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      orderId,
    } = req.body;

    if (!orderId) {
      return res.status(400).json({
        success: false,
        message: "Order ID is required",
      });
    }

    const order = orders.find((item) => item._id === orderId);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    if (order.status.toLowerCase() === "paid") {
      return res.json({
        success: true,
        message: "Order already marked as paid",
      });
    }

    if (razorpay && process.env.KEY_SECRET) {
      if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        return res.status(400).json({
          success: false,
          message: "Missing payment verification data",
        });
      }

      const generatedSignature = crypto
        .createHmac("sha256", process.env.KEY_SECRET)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest("hex");

      if (generatedSignature !== razorpay_signature) {
        return res.status(400).json({
          success: false,
          message: "Invalid payment signature",
        });
      }
    }

    order.status = "Paid";
    order.paymentId = razorpay_payment_id || createLocalId("payment");
    order.razorpayOrderId = razorpay_order_id || createLocalId("rzp");
    order.updatedAt = new Date().toISOString();

    return res.json({
      success: true,
      message: "Payment verified successfully",
    });

  } catch (error) {
    console.error("Verification Error:", error);

    return res.status(500).json({
      success: false,
      message: "Payment verification failed",
    });
  }
});

app.post("/api/signup", async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    res.status(400).send({ message: "Name, email, and password are required" });
    return;
  }

  try {
    const normalizedEmail = email.toLowerCase().trim();
    const existingUser = users.find((user) => user.email === normalizedEmail);
    if (existingUser) {
      res.status(409).send({ message: "A user with this email already exists" });
      return;
    }

    const user = {
      _id: createLocalId("user"),
      name: name.trim(),
      email: normalizedEmail,
      password,
      createdAt: new Date().toISOString(),
    };

    users.push(user);

    res.status(201).send({
      message: "Account created successfully",
      user: { id: user._id, name: user.name, email: user.email },
    });
  } catch (error) {
    res.status(500).send({ message: "Unable to create account", error: error.message });
  }
});

app.post("/api/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    res.status(400).send({ message: "Email and password are required" });
    return;
  }

  try {
    const normalizedEmail = email.toLowerCase().trim();
    const user = users.find(
      (item) => item.email === normalizedEmail && item.password === password
    );

    if (!user) {
      res.status(401).send({ message: "Invalid email or password" });
      return;
    }

    res.send({
      message: "Logged in successfully",
      user: { id: user._id, name: user.name, email: user.email },
    });
  } catch (error) {
    res.status(500).send({ message: "Unable to login", error: error.message });
  }
});

app.post("/api/contact", async (req, res) => {
  const { firstName, lastName, email, subject, message } = req.body;

  if (!firstName || !email || !message) {
    res.status(400).send({ message: "First name, email, and message are required" });
    return;
  }

  try {
    contacts.push({
      _id: createLocalId("msg"),
      firstName,
      lastName,
      email,
      subject,
      message,
      createdAt: new Date().toISOString(),
    });

    res.status(201).send({ message: "Thanks for reaching out. We will contact you soon." });
  } catch (error) {
    res.status(500).send({ message: "Unable to send message", error: error.message });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Loaded ${normalizeProducts(loadProducts()).length} products from allproducts.json`);
  if (!hasRazorpayKeys) {
    console.log("Razorpay keys not found. Running in local mock payment mode.");
  }
  console.log(`Server started at port ${PORT}`);
});
