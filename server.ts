import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";

const db = new Database("reports.db");

// Initialize database
db.exec(`
  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT,
    description TEXT,
    suggestion TEXT,
    status TEXT,
    photoUrl TEXT,
    findingType TEXT,
    estimationDate TEXT,
    plannedAction TEXT,
    closedAt TEXT
  )
`);

// Seed data if empty
const count = db.prepare("SELECT COUNT(*) as count FROM reports").get() as { count: number };
if (count.count === 0) {
  const insert = db.prepare(`
    INSERT INTO reports (date, description, suggestion, status, photoUrl, findingType)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insert.run("2024-02-24", "Kebocoran pipa di area produksi", "Segera ganti seal pipa", "OPEN", "https://picsum.photos/seed/leak/400/300", "SAFETY");
  insert.run("2024-02-23", "Lampu gudang mati", "Ganti bohlam LED", "IN_PROGRESS", "https://picsum.photos/seed/light/400/300", "FACILITY");
  insert.run("2024-02-22", "Kabel terkelupas di ruang panel", "Bungkus dengan isolasi listrik", "CLOSED", "https://picsum.photos/seed/wire/400/300", "ELECTRICAL");
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.get("/api/reports", (req, res) => {
    const status = req.query.status;
    let reports;
    if (status) {
      reports = db.prepare("SELECT * FROM reports WHERE status = ?").all(status);
    } else {
      reports = db.prepare("SELECT * FROM reports").all();
    }
    res.json(reports);
  });

  app.get("/api/reports/stats", (req, res) => {
    const stats = db.prepare(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN status = 'OPEN' THEN 1 ELSE 0 END) as open,
        SUM(CASE WHEN status = 'IN_PROGRESS' THEN 1 ELSE 0 END) as in_progress,
        SUM(CASE WHEN status = 'CLOSED' THEN 1 ELSE 0 END) as closed
      FROM reports
    `).get();
    res.json(stats);
  });

  app.post("/api/reports", (req, res) => {
    const { date, description, suggestion, status, photoUrl, findingType } = req.body;
    const result = db.prepare(`
      INSERT INTO reports (date, description, suggestion, status, photoUrl, findingType)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(date, description, suggestion, status, photoUrl, findingType);
    res.json({ id: result.lastInsertRowid });
  });

  app.patch("/api/reports/:id", (req, res) => {
    const { id } = req.params;
    const { estimationDate, plannedAction, status, closedAt } = req.body;
    
    const current = db.prepare("SELECT * FROM reports WHERE id = ?").get(id) as any;
    if (!current) return res.status(404).json({ error: "Not found" });

    const newStatus = status || (current.status === 'OPEN' ? 'IN_PROGRESS' : current.status);
    
    db.prepare(`
      UPDATE reports 
      SET estimationDate = ?, plannedAction = ?, status = ?, closedAt = ?
      WHERE id = ?
    `).run(
      estimationDate || current.estimationDate,
      plannedAction || current.plannedAction,
      newStatus,
      closedAt || current.closedAt,
      id
    );

    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist/index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
