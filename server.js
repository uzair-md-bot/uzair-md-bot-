
const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs/promises");
const pino = require("pino");
const QRCode = require("qrcode");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.BOT_API_KEY;
const AUTH_DIR = path.join(__dirname, "auth_info");

let socket = null;
let qrCode = null;
let pairingCode = null;
let botStatus = "Disconnected";
let baileys = null;
let saveCreds = null;

function adminAuth(req, res, next) {
  const supplied = req.headers["x-admin-key"];

  if (!API_KEY) {
    return res.status(503).json({
      error: "BOT_API_KEY environment variable is required"
    });
  }

  if (
    typeof supplied !== "string" ||
    supplied.length !== API_KEY.length ||
    !require("crypto").timingSafeEqual(
      Buffer.from(supplied),
      Buffer.from(API_KEY)
    )
  ) {
    return res.status(401).json({
      error: "Unauthorized"
    });
  }

  next();
}

app.use("/api/whatsapp", adminAuth);

async function startBot() {
  if (socket) return;

  baileys = await import("@whiskeysockets/baileys");

  const {
    default: makeWASocket,
    useMultiFileAuthState
  } = baileys;

  const auth = await useMultiFileAuthState(AUTH_DIR);
  saveCreds = auth.saveCreds;

  socket = makeWASocket({
    auth: auth.state,
    logger: pino({ level: "silent" }),
    printQRInTerminal: false,
    browser: ["UZAIR MD BOT", "Chrome", "1.0.0"],
    syncFullHistory: false
  });

  socket.ev.on("creds.update", saveCreds);

  socket.ev.on("connection.update", async (update) => {
    const { connection, qr, lastDisconnect } = update;

    if (qr) {
      qrCode = await QRCode.toDataURL(qr);
      botStatus = "Waiting for QR Scan";
    }

    if (connection === "open") {
      qrCode = null;
      pairingCode = null;
      botStatus = "Connected";
      console.log("UZAIR MD BOT WhatsApp Connected");
    }

    if (connection === "close") {
      const code =
        lastDisconnect?.error?.output?.statusCode;

      botStatus = "Disconnected";
      qrCode = null;
      pairingCode = null;
      socket = null;

      console.log("WhatsApp disconnected:", code);
    }
  });
}

app.get("/api/whatsapp/status", (req, res) => {
  res.json({
    bot: "UZAIR MD BOT",
    status: botStatus,
    connected: botStatus === "Connected"
  });
});

app.post("/api/whatsapp/start", async (req, res) => {
  try {
    await startBot();

    res.json({
      success: true,
      message: "WhatsApp connection started",
      status: botStatus
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Could not start WhatsApp"
    });
  }
});

app.get("/api/whatsapp/qr", (req, res) => {
  if (!qrCode) {
    return res.json({
      success: false,
      message: "QR not ready. Start the bot first."
    });
  }

  res.json({
    success: true,
    qr: qrCode
  });
});

app.post("/api/whatsapp/pair", async (req, res) => {
  try {
    const phone = String(req.body.phone || "")
      .replace(/\D/g, "");

    if (!/^\d{10,15}$/.test(phone)) {
      return res.status(400).json({
        error: "Enter phone number with country code"
      });
    }

    await startBot();

    await new Promise(resolve =>
      setTimeout(resolve, 1500)
    );

    if (!socket) {
      throw new Error("WhatsApp socket unavailable");
    }

    const code = await socket.requestPairingCode(phone);
    pairingCode = code;

    res.json({
      success: true,
      pairingCode: code
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Could not generate pairing code"
    });
  }
});

app.post("/api/whatsapp/logout", async (req, res) => {
  try {
    if (socket) {
      socket.end(undefined);
      socket = null;
    }

    await fs.rm(AUTH_DIR, {
      recursive: true,
      force: true
    });

    qrCode = null;
    pairingCode = null;
    botStatus = "Disconnected";

    res.json({
      success: true,
      message: "WhatsApp session cleared"
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Logout failed"
    });
  }
});

app.get("/api/health", (req, res) => {
  res.json({
    name: "UZAIR MD BOT",
    server: "Running"
  });
});

app.listen(PORT, () => {
  console.log("UZAIR MD BOT running on port " + PORT);
});
