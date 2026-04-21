import jwt from "jsonwebtoken";
import express from "express";
import cors from "cors";
import { DBPoolRequest } from "./controller/DBPoolRequest.js";
import { authMiddleware } from "./middleware/authMiddleware.js";
import dotenv from "dotenv";

dotenv.config();
const JWT_SECRET = process.env.JWT_SECRET || "fallback_secret";
const app = express();
const PORT = process.env.PORT || 3002;
const dbPool = mysql.createPool({
  uri: process.env.DATABASE_URL
});;
app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.send("Hello World!");
});

app.get("/users", async (req, res) => {
  try {
    const [rows] = await dbPool.query("select * from users");
    console.log(`\x1b[31m HEALTH_CHECK \x1b[0m`);
    console.log(rows);
    res.json(rows);
  } catch (error: any) {
    console.error("🔴 MySQL ERROR OBJECT:", error);
    res.status(500).json({ error: error.sqlMessage || error.message });
  }
});

app.get("/vacations", authMiddleware, async (req, res) => {
  try {
    const [rows] = await dbPool.query(`
      SELECT v.*, COUNT(f.user_id) AS followers_count
      FROM vacations_db.vacations v
      LEFT JOIN vacations_db.followers f ON v.vacation_id = f.vacation_id
      GROUP BY v.vacation_id
    `);
    console.log(`\x1b[31m HEALTH_CHECK \x1b[0m`);
    console.log(rows);
    res.json(rows);
  } catch (error: any) {
    console.error("🔴 MySQL ERROR OBJECT:", error);
    res.status(500).json({ error: error.sqlMessage || error.message });
  }
});

app.post("/api/follow", authMiddleware, async (req, res) => {
  console.log("api/follow called with body:", req.body);
  const userId = req.body.userId;
  const vacationId = req.body.vacationId;
  console.log("api/follow called with body:", userId, vacationId);
  try {
    await dbPool.query(
      "INSERT INTO followers (user_id, vacation_id) VALUES (?, ?)",
      [userId, vacationId],
    );
    res.json({ message: "Followed successfully" });
  } catch (error: any) {
    console.error("🔴 MySQL ERROR OBJECT:", error);
    res.status(500).json({ error: error.sqlMessage || error.message });
  }
});

app.get("/api/followed", authMiddleware, async (req, res) => {
  console.log("api/followed called with query:", req.query);
  const userId = (req as any).user.userId;
  console.log("api/followed called with userId:", (req as any).user);

  try {
    const [rows] = await dbPool.query(
      "SELECT vacation_id FROM followers WHERE user_id = ?",
      [userId],
    );
    console.log("Followed vacations query result:", rows);
    const followedVacationIds = (rows as any[]).map((row) =>
      Number(row.vacation_id),
    );
    res.json(followedVacationIds);
    console.log("Followed vacations IDs:", followedVacationIds);
  } catch (error: any) {
    console.error("🔴 MySQL ERROR OBJECT:", error);
    res.status(500).json({ error: error.sqlMessage || error.message });
  }
});

app.delete("/api/unfollow", authMiddleware, async (req, res) => {
  const userId = (req as any).user.userId;
  const vacationId = req.body.vacationId;
  try {
    await dbPool.query(
      "DELETE FROM followers WHERE user_id = ? AND vacation_id = ?",
      [userId, vacationId],
    );
    res.json({ message: "Unfollowed successfully" });
  } catch (error: any) {
    console.error("🔴 MySQL ERROR OBJECT:", error);
    res.status(500).json({ error: error.sqlMessage || error.message });
  }
});

app.post("/api/vacations", authMiddleware, async (req, res) => {
  const { destination, description, start_date, end_date, price, image_url } =
    req.body;
  if (
    !destination ||
    !description ||
    !start_date ||
    !end_date ||
    !price ||
    !image_url
  ) {
    res.status(400).json({ message: "All fields are required" });
    return;
  }
  try {
    const [result] = await dbPool.query(
      `INSERT INTO vacations (destination, description, start_date, end_date, price, image_url)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [destination, description, start_date, end_date, price, image_url],
    );
    const insertedId = (result as any).insertId;

    const [rows] = await dbPool.query(
      "SELECT * FROM vacations AS follower_count FROM vacations v WHERE vacation_id = ?",
      [insertedId],
    );
    res.status(201).json((rows as any[])[0]);
  } catch (error: any) {
    console.error("🔴 Create vacation error:", error);
    res.status(500).json({ error: error.sqlMessage || error.message });
  }
});

app.put("/api/vacations/:id", authMiddleware, async (req, res) => {
  const vacationId = req.params.id;
  const { destination, description, start_date, end_date, price, image_url } =
    req.body;
  try {
    await dbPool.query(
      `UPDATE vacations 
       SET destination = ?, description = ?, start_date = ?, end_date = ?, price = ?, image_url = ?
       WHERE vacation_id = ?`,
      [
        destination,
        description,
        start_date,
        end_date,
        price,
        image_url,
        vacationId,
      ],
    );
    res.json({ message: "Vacation updated successfully" });
  } catch (error: any) {
    console.error("🔴 Update vacation error:", error);
    res.status(500).json({ error: error.sqlMessage || error.message });
  }
});

app.get("/api/vacations/followers-count", authMiddleware, async (req, res) => {
  try {
    const [rows] = await dbPool.query(`
      SELECT v.destination, COUNT(f.user_id) AS followers
      FROM vacations v
      LEFT JOIN followers f ON v.vacation_id = f.vacation_id
      GROUP BY v.vacation_id, v.destination
      ORDER BY v.destination
    `);
    const data = (rows as any[]).map((row) => ({
      destination: row.destination,
      followers: Number(row.followers),
    }));
    res.json(data);
  } catch (error: any) {
    console.error("🔴 Chart data error:", error);
    res.status(500).json({ error: error.sqlMessage || error.message });
  }
});

app.delete("/api/vacations/:id", authMiddleware, async (req, res) => {
  const vacationId = req.params.id;
  try {
    await dbPool.query("DELETE FROM vacations WHERE vacation_id = ?", [
      vacationId,
    ]);
    res.json({ message: "Vacation deleted successfully" });
  } catch (error: any) {
    console.error("🔴 Delete vacation error:", error);
    res.status(500).json({ error: error.sqlMessage || error.message });
  }
});

app.post("/login", express.json(), async (req, res) => {
  const { email, password } = req.body;
  try {
    const [rows] = await dbPool.query(
      "SELECT * FROM users WHERE email = ? AND password = ?",
      [email, password],
    );
    console.log("Login attempt for email:", email);

    if ((rows as any[]).length > 0) {
      const user = (rows as any[])[0];
      const token = jwt.sign(
        { userId: user.user_id, email: user.email, role: user.role },
        JWT_SECRET,
        { expiresIn: "2m" },
      );
      res.json({
        message: "Login successful",
        token: token,
        user: user,
      });
      console.log("TOKEN PAYLOAD:", { userId: user.id, email: user.email });
    } else {
      res.status(401).json({ message: "Invalid email or password" });
    }
  } catch (error: any) {
    console.error("🔴 MySQL ERROR OBJECT:", error);
    res.status(500).json({ error: error.sqlMessage || error.message });
  }
});

app.post("/register", express.json(), async (req, res) => {
  const { firstName, lastName, email, password } = req.body;
  if (!firstName || !lastName || !email || !password) {
    res.status(400).json({ message: "All fields are required" });
    return;
  }

  if (password.length < 4) {
    res.status(400).json({ message: "Password must be at least 4 characters" });
    return;
  }
  try {
    const [existing] = await dbPool.query(
      "SELECT * FROM users WHERE email = ?",
      [email],
    );

    if ((existing as any[]).length > 0) {
      res.status(409).json({ message: "Email already in use" });
      return;
    }

    const [result] = await dbPool.query(
      "INSERT INTO users (first_name, last_name, email, password) VALUES (?, ?, ?, ?)",
      [firstName, lastName, email, password],
    );

    const insertedId = (result as any).insertId;

    console.log("New user registered:", email);

    res.status(201).json({
      message: "Registration successful",
      user: {
        id: insertedId,
        firstName,
        lastName,
        email,
      },
    });
  } catch (error: any) {
    console.error("🔴 MySQL ERROR OBJECT:", error);
    res.status(500).json({ error: error.sqlMessage || error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
