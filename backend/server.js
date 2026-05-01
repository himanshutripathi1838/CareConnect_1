import express from "express"
import cors from 'cors'
import 'dotenv/config'
import connectDB from "./config/mongodb.js"
import connectCloudinary from "./config/cloudinary.js"
import userRouter from "./routes/userRoute.js"
import doctorRouter from "./routes/doctorRoute.js"
import adminRouter from "./routes/adminRoute.js"

// app config
const app = express()
const port = process.env.PORT || 4000
connectDB()
connectCloudinary()

// middlewares
app.use(express.json())
app.use(cors())

// api endpoints
app.use("/api/user", userRouter)
app.use("/api/admin", adminRouter)
app.use("/api/doctor", doctorRouter)

app.get("/", (req, res) => {
  res.send("API Working")
});

app.listen(port, () => console.log(`Server started on PORT:${port}`))



// import express from "express";
// import cors from "cors";
// import "dotenv/config";

// import connectDB from "./config/mongodb.js";
// import connectCloudinary from "./config/cloudinary.js";

// import userRouter from "./routes/userRoute.js";
// import doctorRouter from "./routes/doctorRoute.js";
// import adminRouter from "./routes/adminRoute.js";

// const app = express();

// // ✅ Global connection flag (important for serverless)
// let isConnected = false;

// // ✅ connect DB only once
// const initConnections = async () => {
//   if (!isConnected) {
//     await connectDB();
//     await connectCloudinary();
//     isConnected = true;
//     console.log("DB + Cloudinary Connected");
//   }
// };

// // middlewares
// app.use(express.json());
// app.use(cors());

// // ✅ middleware to ensure DB connected before any request
// app.use(async (req, res, next) => {
//   await initConnections();
//   next();
// });

// // api endpoints
// app.use("/api/user", userRouter);
// app.use("/api/admin", adminRouter);
// app.use("/api/doctor", doctorRouter);

// // test route
// adminRouter.get("/", (req, res) => {
//   res.send("Admin route working");
// });
// // ❌ remove this
// // app.listen(port, () => console.log(...))

// // ✅ Vercel needs this
// export default app;
