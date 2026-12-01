
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.json({
    name: "UZAIR MD BOT",
    status: "Online",
    message: "Welcome to UZAIR MD BOT API"
  });
});

app.get("/status", (req, res) => {
  res.json({
    whatsappBot: "Ready for setup",
    mdBot: "Ready for setup",
    server: "Running"
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log("UZAIR MD BOT Server Started on port " + PORT);
});
