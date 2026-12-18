import { Hono } from "hono";
import { Env } from "types";
import { syncExamFiles } from "@controllers/exam-files.controller";

const router = new Hono<{ Bindings: Env }>();

router.post("/exam-files/sync", syncExamFiles);

export default router;
