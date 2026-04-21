import type { NextFunction } from "express";
import type { Request, Response } from "express";
import jwt from "jsonwebtoken";

const JWT_SECRET = "secret_key";

export function authMiddleware(req:Request, res:Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({ message: "No token provided" });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token as any, JWT_SECRET);
    (req as any).user = decoded; 
    console.log("Authorization header:", req.headers.authorization);
    next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid token" });
  }
}