require("dotenv").config();
const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const webpush = require("web-push");

// === Configuration ===
const VAPID_PUBLIC_KEY =
  process.env.VAPID_PUBLIC_KEY ||
  "BHp1wuXXubGNorYQ50WXakykO_ubGSKmZhcgLmj-cE959bDqpTaqIMjp4AA9R4QdYSZ2qsVeG1g_Ei9aZ77SvsE";
const VAPID_PRIVATE_KEY =
  process.env.VAPID_PRIVATE_KEY ||
  "pylJ3NOCFHpQawRCPPHAIP7zqnpsisIFmY0zF2flyuM";
const PORT = process.env.PORT || 3000;

if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
  console.warn(
    "⚠️  VAPID keys not set in environment. Run generateVapidKeys.js and set VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY."
  );
} else {
  try {
    webpush.setVapidDetails(
      "mailto:frettysirait26@gmail.com",
      VAPID_PUBLIC_KEY,
      VAPID_PRIVATE_KEY
    );
  } catch (err) {
    console.error(
      "Failed to set VAPID details:",
      err && err.stack ? err.stack : err
    );
  }
}

// Global error handlers to help debugging when running with `node index.js`
process.on("uncaughtException", (err) => {
  console.error(
    "Uncaught exception in push-server:",
    err && err.stack ? err.stack : err
  );
  process.exit(1);
});
process.on("unhandledRejection", (reason) => {
  console.error(
    "Unhandled promise rejection in push-server:",
    reason && reason.stack ? reason.stack : reason
  );
});

const app = express();
app.use(cors());
app.use(bodyParser.json());

// Simple in-memory storage for subscriptions. Replace with DB in production.
const subscriptions = new Map();

// --- ROUTES ---

// Root route (optional, just for testing)
app.get("/", (req, res) => {
  res.send("✅ Push server is running on http://localhost:3000");
});

// Return public key for frontend
app.get("/vapidPublicKey", (req, res) => {
  res.json({ publicKey: VAPID_PUBLIC_KEY });
});

// Subscribe route
app.post("/subscribe", (req, res) => {
  const { subscription, userId } = req.body;
  if (!subscription)
    return res.status(400).json({ error: "Missing subscription" });

  const key = userId || subscription.endpoint;
  subscriptions.set(key, subscription);
  console.log("🔔 New subscription added:", key);
  // for debug: show endpoint (shortened)
  try {
    console.log(
      "   endpoint:",
      subscription && subscription.endpoint
        ? subscription.endpoint.slice(0, 80)
        : "n/a"
    );
  } catch (e) {}
  res.json({ success: true });
});

// Unsubscribe route
app.post("/unsubscribe", (req, res) => {
  const { key } = req.body;
  if (key && subscriptions.has(key)) subscriptions.delete(key);
  console.log("🔕 Unsubscribe called for", key);
  res.json({ success: true });
});

// Debug helper: list current subscription keys
app.get("/subscriptions", (req, res) => {
  try {
    const list = Array.from(subscriptions.keys());
    res.json({ count: list.length, keys: list });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Send notification manually
app.post("/sendNotification", async (req, res) => {
  const payload = req.body || {};
  const promises = [];

  for (const [key, sub] of subscriptions.entries()) {
    promises.push(
      webpush.sendNotification(sub, JSON.stringify(payload)).catch((err) => {
        console.error("sendNotification error", err);
        if (err.statusCode === 404 || err.statusCode === 410)
          subscriptions.delete(key);
      })
    );
  }

  try {
    await Promise.all(promises);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Trigger story (simulate new story creation)
app.post("/triggerStory", async (req, res) => {
  const story = req.body;
  if (!story) return res.status(400).json({ error: "Missing story" });

  const id = story.id || story._id || story.storyId || "";
  const payload = {
    title: `New story by ${story.name || "Someone"}`,
    body: (story.description || "").slice(0, 160),
    icon: story.photoUrl || story.photo || undefined,
    data: { url: `/#/detail/${id}`, storyId: id },
  };

  try {
    await Promise.all(
      Array.from(subscriptions.values()).map((sub) =>
        webpush.sendNotification(sub, JSON.stringify(payload)).catch((err) => {
          console.error("push err", err);
        })
      )
    );
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Start server
const server = app.listen(PORT, () => {
  console.log(`🚀 Push server running on http://localhost:${PORT}`);
});

server.on("error", (err) => {
  console.error(
    "Push server failed to start:",
    err && err.stack ? err.stack : err
  );
  process.exit(1);
});
