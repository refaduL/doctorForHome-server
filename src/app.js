import cors from "cors";
import express from "express";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";
dotenv.config();

import doctorRouter from "./routes/doctorRoutes.js";
import patientRouter from "./routes/patientRoutes.js";
import appointmentRouter from "./routes/appointmentRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import { models } from "./config/database.js";


const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  }),
);

app.use(cookieParser());
app.use(express.json());

// middlewares
if (process.env.NODE_ENV === "development") {
  const morgan = (await import("morgan")).default;
  app.use(morgan("dev"));
}





// test route
app.get("/api/test", (req, res) => {
  res.send("API is working. Client URL: " + process.env.CLIENT_URL);
});

app.use("/api/auth", authRoutes(models));
app.use("/api/patients", patientRouter);
app.use("/api/doctors", doctorRouter);
app.use("/api/appointments", appointmentRouter);

export default app;


// //Protecting other routes
// import { protect, requireRole } from "./middleware/authMiddleware.js";

// // Any authenticated user
// apppointmentRouter.post("api/appointments", protect, getAppointments);

// // Patients only
// apppointmentRouter.post("/api/appointments", protect, requireRole("patient"), createAppointment);
 
