import { Hono } from "hono";
import { syncExamList } from "@controllers/exam-list.controller";

const router = new Hono();

router.post("/exam-list/sync", syncExamList);

export default router;
