import { createApp } from "./app.js";
import { config } from "./config.js";

const app = createApp();

app.listen(config.port, () => {
  console.log(
    `Server started on port ${config.port} (http://localhost:${config.port})`,
  );
});
