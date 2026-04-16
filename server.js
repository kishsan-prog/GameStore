const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const rootDir = __dirname;
const dataDir = path.join(rootDir, "data");
const uploadsDir = path.join(rootDir, "uploads");
const imagesDir = path.join(uploadsDir, "images");
const zipsDir = path.join(uploadsDir, "zips");
const dbPath = path.join(dataDir, "games.json");

ensureDir(dataDir);
ensureDir(uploadsDir);
ensureDir(imagesDir);
ensureDir(zipsDir);
ensureDb();

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === "image") {
      cb(null, imagesDir);
      return;
    }

    cb(null, zipsDir);
  },
  filename: (req, file, cb) => {
    const safeExtension = path.extname(file.originalname) || "";
    cb(null, `${Date.now()}-${crypto.randomUUID()}${safeExtension}`);
  },
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (file.fieldname === "image" && file.mimetype.startsWith("image/")) {
      cb(null, true);
      return;
    }

    const isZipMime = file.mimetype === "application/zip" || file.mimetype === "application/x-zip-compressed";
    const isZipName = path.extname(file.originalname).toLowerCase() === ".zip";
    if (file.fieldname === "zipFile" && (isZipMime || isZipName)) {
      cb(null, true);
      return;
    }

    cb(new Error("Invalid file type"));
  },
});

app.use(express.static(rootDir));
app.use("/uploads", express.static(uploadsDir));

app.get("/api/games", (req, res) => {
  res.json(readGames());
});

app.post("/api/games", upload.fields([
  { name: "image", maxCount: 1 },
  { name: "zipFile", maxCount: 1 },
]), (req, res) => {
  const name = (req.body.name || "").trim();
  const description = (req.body.description || "").trim();
  const image = req.files?.image?.[0];
  const zipFile = req.files?.zipFile?.[0];

  if (!name || !description || !image || !zipFile) {
    cleanupUploadedFiles([image, zipFile]);
    res.status(400).json({ error: "Name, description, image, and ZIP file are required." });
    return;
  }

  const games = readGames();
  const game = {
    id: crypto.randomUUID(),
    name,
    description,
    imageUrl: `/uploads/images/${image.filename}`,
    zipUrl: `/uploads/zips/${zipFile.filename}`,
    zipName: zipFile.originalname,
    createdAt: new Date().toISOString(),
  };

  games.unshift(game);
  writeGames(games);
  res.status(201).json(game);
});

app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError || error.message === "Invalid file type") {
    res.status(400).json({ error: "Please upload an image and a ZIP file." });
    return;
  }

  console.error(error);
  res.status(500).json({ error: "Something went wrong on the server." });
});

app.listen(PORT, () => {
  console.log(`Games Playstore running on http://localhost:${PORT}`);
});

function ensureDir(targetPath) {
  fs.mkdirSync(targetPath, { recursive: true });
}

function ensureDb() {
  if (!fs.existsSync(dbPath)) {
    fs.writeFileSync(dbPath, "[]", "utf8");
  }
}

function readGames() {
  const raw = fs.readFileSync(dbPath, "utf8");
  return JSON.parse(raw);
}

function writeGames(games) {
  fs.writeFileSync(dbPath, JSON.stringify(games, null, 2), "utf8");
}

function cleanupUploadedFiles(files) {
  files.filter(Boolean).forEach((file) => {
    fs.unlink(file.path, () => {});
  });
}
