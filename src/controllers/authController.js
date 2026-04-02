/**
 * controllers/authController.js
 *
 * Handles login, register, /me, and logout for all three roles:
 *   patient  → patients table       (patient_id, patient_name, email, mobile, pass)
 *   doctor   → doctors table        (doctor_id,  doctor_name,  email, pass)
 *   admin    → administration table (manager_id, manager_name, email, pass)
 *
 * JWT payload: { id, role, name }
 * Token stored in HttpOnly cookie "token" (not accessible from JS).
 *
 * Dependencies:
 *   npm install bcryptjs jsonwebtoken
 *   JWT_SECRET in .env
 */

import bcrypt  from "bcryptjs";
import jwt     from "jsonwebtoken";

// ─── helpers ──────────────────────────────────────────────────────────────────

const COOKIE_OPTIONS = {
  httpOnly: true,                      // not accessible via document.cookie
  secure:   process.env.NODE_ENV === "production",
  sameSite: "lax",
  maxAge:   7 * 24 * 60 * 60 * 1000,  // 7 days in ms
  path: '/',       // ADD THIS - ensure cookie is available on all paths
};

const signToken = (payload) =>
  jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "7d" });

/**
 * Resolve the correct Sequelize model and identity fields for a given role.
 * @param {string} role  "patient" | "doctor" | "admin"
 * @param {object} models  Sequelize models object from db
 */
const resolveRole = (role, models) => {
  switch (role) {
    case "patient":
      return {
        Model:   models.patients,
        idField: "patient_id",
        nameField: "patient_name",
      };
    case "doctor":
      return {
        Model:   models.doctors,
        idField: "doctor_id",
        nameField: "doctor_name",
      };
    case "admin":
      return {
        Model:   models.administration,
        idField: "manager_id",
        nameField: "manager_name",
      };
    default:
      return null;
  }
};

// ─── POST /api/auth/login ─────────────────────────────────────────────────────

/**
 * Body: { email, password, role }
 * role must be "patient" | "doctor" | "admin"
 */
export const login = (models) => async (req, res) => {
  try {
    const { email, password, role } = req.body;

    if (!email || !password || !role)
      return res.status(400).json({ message: "Email, password, and role are required." });

    const resolved = resolveRole(role, models);
    if (!resolved)
      return res.status(400).json({ message: "Invalid role." });

    const { Model, idField, nameField } = resolved;

    // Find user by email
    const user = await Model.findOne({ where: { email } });
    if (!user)
      return res.status(401).json({ message: "Invalid email or password." });

    // Compare password against hashed pass column
    const match = await bcrypt.compare(password, user.pass);
    if (!match)
      return res.status(401).json({ message: "Invalid email or password." });

    // Issue JWT
    const payload = {
      id:   user[idField],
      role,
      name: user[nameField],
    };

    const token = signToken(payload);
    res.cookie("token", token, COOKIE_OPTIONS);

    return res.status(200).json({
      message: "Login successful.",
      user: {
        id:    payload.id,
        name:  payload.name,
        role:  payload.role,
        email: user.email,
      },
    });
  } catch (err) {
    console.error("[authController/login]", err);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// ─── POST /api/auth/register ──────────────────────────────────────────────────

/**
 * Patients only — doctors and admins are created through the admin panel.
 *
 * Body: { patient_name, email, password, mobile, gender, age, city }
 * city defaults to "Not Specified" if omitted.
 */
export const register = (models) => async (req, res) => {
  console.log("req body is: ", req.body);
  try {
    const {
      patient_name,
      email,
      password,
      mobile,
      gender,
      age,
      city = "Not Specified",
    } = req.body;

    // Required field check
    if (!patient_name || !email || !password || !mobile || !gender || !age)
      return res.status(400).json({
        message: "patient_name, email, password, mobile, gender, and age are required.",
      });

    // Duplicate email check
    const existing = await models.patients.findOne({ where: { email } });
    if (existing)
      return res.status(409).json({ message: "An account with this email already exists." });

    // Hash password
    const hashed = await bcrypt.hash(password, 12);

    console.log("info collected: ", {patient_name,
      email,
      password,
      mobile,
      gender,
      age});
    
    // Create patient record
    const newPatient = await models.patients.create({
      patient_name,
      email,
      pass:            hashed,
      mobile,
      gender,
      age:             Number(age),
      city,
      account_created: new Date().toISOString().split("T")[0],
    });

    // Auto-login after registration
    const payload = {
      id:   newPatient.patient_id,
      role: "patient",
      name: newPatient.patient_name,
    };

    const token = signToken(payload);
    res.cookie("token", token, COOKIE_OPTIONS);

    return res.status(201).json({
      message: "Registration successful.",
      user: {
        id:    payload.id,
        name:  payload.name,
        role:  payload.role,
        email: newPatient.email,
      },
    });
  } catch (err) {
    console.error("[authController/register]", err);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────

/**
 * Returns the authenticated user's profile from the database.
 * Requires authMiddleware — req.user is already verified.
 */
export const me = (models) => async (req, res) => {
  try {
    const { id, role } = req.user;
    
    const resolved = resolveRole(role, models);
    if (!resolved)
      return res.status(400).json({ message: "Invalid role in token." });

    const { Model, idField, nameField } = resolved;
    const user = await Model.findOne({ where: { [idField]: id } });

    if (!user)
      return res.status(404).json({ message: "User not found." });

    // Return safe profile — never include pass
    return res.status(200).json({
      id:    user[idField],
      name:  user[nameField],
      role,
      email: user.email,
      mobile: user.mobile ?? null,
      // role-specific extras
      ...(role === "patient" && {
        gender:          user.gender,
        age:             user.age,
        city:            user.city,
        account_created: user.account_created,
      }),
      ...(role === "doctor" && {
        gender:         user.gender,
        specialization: user.specialization,
        qualifications: user.qualifications,
        fee:            user.fee,
        branchID:       user.branchID,
        deptID:         user.deptID,
      }),
      ...(role === "admin" && {
        gender:   user.gender,
        branchID: user.branchID,
      }),
    });
  } catch (err) {
    console.error("[authController/me]", err);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// ─── POST /api/auth/logout ────────────────────────────────────────────────────

export const logout = (_req, res) => {
  res.clearCookie("token", {
    httpOnly: true,
    secure:   process.env.NODE_ENV === "production",
    sameSite: "strict",
  });
  return res.status(200).json({ message: "Logged out successfully." });
};