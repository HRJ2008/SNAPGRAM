import express from "express";
import { fileURLToPath } from "node:url";
const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
  });
  next();
});
app.use(
  express.static(fileURLToPath(new URL("./dist/", import.meta.url)), {
    setHeaders(res, path) {
      if (path.endsWith(".html")) res.set("Cache-Control", "no-cache");
    },
  }),
);
const port = Number(process.env.PORT || 4173);
app.listen(port, process.env.HOST || "0.0.0.0", () =>
  console.log("Snapgram listening on port " + port),
);
