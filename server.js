/**
 * 本地開發用 Express server
 * 部署到 Vercel 時不會用到這個檔案
 */
require("dotenv").config();
const express = require("express");
const webhook = require("./api/webhook");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.all("/api/webhook", (req, res) => webhook(req, res));

app.get("/", (req, res) => {
  res.json({ status: "ok", message: "HHG LINE Bot 本地開發伺服器運行中" });
});

app.listen(PORT, () => {
  console.log(`LINE Bot 伺服器運行於 http://localhost:${PORT}`);
  console.log(`Webhook URL: http://localhost:${PORT}/api/webhook`);
});
