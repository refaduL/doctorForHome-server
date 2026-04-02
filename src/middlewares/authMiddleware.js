/**
 * middleware/authMiddleware.js
 *
 * Two exports:
 *
 *   protect
 *     Reads JWT from HttpOnly cookie "token".
 *     Verifies it and attaches req.user = { id, role, name }.
 *     Returns 401 if missing or invalid.
 *
 *   requireRole(...roles)
 *     Role guard — use after protect.
 *     e.g.  router.get("/admin-only", protect, requireRole("admin"), handler)
 *     Returns 403 if the authenticated role isn't in the allowed list.
 *
 * Usage:
 *   import { protect, requireRole } from "../middleware/authMiddleware.js";
 */

import jwt from "jsonwebtoken";

// ─── protect ──────────────────────────────────────────────────────────────────

export const protect = (req, res, next) => {
  const token = req.cookies?.token;

  if (!token)
    return res.status(401).json({ message: "Not authenticated. Please log in." });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    // decoded: { id, role, name, iat, exp }
    req.user = { id: decoded.id, role: decoded.role, name: decoded.name };
    next();
  } catch (err) {
    // Handle expired or tampered tokens gracefully
    const message =
      err.name === "TokenExpiredError"
        ? "Session expired. Please log in again."
        : "Invalid token. Please log in.";
    return res.status(401).json({ message });
  }
};

// ─── requireRole ──────────────────────────────────────────────────────────────

/**
 * @param {...string} roles  Allowed roles e.g. requireRole("admin", "doctor")
 */
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user)
    return res.status(401).json({ message: "Not authenticated." });

  if (!roles.includes(req.user.role))
    return res.status(403).json({
      message: `Access denied. Required role: ${roles.join(" or ")}.`,
    });

  next();
};