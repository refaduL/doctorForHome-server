/**
 * routes/authRoutes.js
 *
 * Mount at /api/auth  in your main app.js / server.js:
 *   app.use("/api/auth", authRoutes(models));
 *
 * Routes:
 *   POST   /api/auth/login     → login (all roles)
 *   POST   /api/auth/register  → register (patients only)
 *   GET    /api/auth/me        → get current user profile  [protected]
 *   POST   /api/auth/logout    → clear cookie
 *
 * Cookie parsing required — add to server.js if not already present:
 *   import cookieParser from "cookie-parser";
 *   app.use(cookieParser());
 *
 * Dependencies:
 *   npm install bcryptjs jsonwebtoken cookie-parser
 */

import express                          from "express";
import { login, register, me, logout }  from "../controllers/authController.js";
import { protect } from "../middlewares/authMiddleware.js";

/**
 * @param {object} models  Sequelize models returned by initModels()
 * @returns {express.Router}
 */
const authRoutes = (models) => {
  const router = express.Router();

  // Public routes
  router.post("/login",    login(models));
  router.post("/register", register(models));
  router.post("/logout",   logout);

  // Protected — requires valid JWT cookie
  router.get("/me", protect, me(models));

  return router;
};

export default authRoutes;