import { Hono } from "hono";
import { Env } from "types";
import { scanExams } from "@controllers/exam-files.controller";

const router = new Hono<{ Bindings: Env }>();

router.post("/exam-files/sync", scanExams);

export default router;
