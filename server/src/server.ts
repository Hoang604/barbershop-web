import express from "express";
import type { Express, Request, Response, NextFunction, RequestHandler } from "express"
import { config } from "./config.js"
import cors from "cors"

const app: Express = express()

function appLogger(req: Request, res: Response, next: NextFunction): void {
  console.log(`Request method: ${req.method}, request path: ${req.path}`)
  next()
}

app.use(appLogger);
app.use(cors({ origin: config.clientOrigin }));
app.use(express.json({ limit: '100kb' }));

app.get('/', function (req: Request, res: Response) {
   res.json({message: "fisrt respsonse from server"})
})

app.listen(3000, () => {
  console.log('Server start on port 3000, open with http://localhost:3000')
})
