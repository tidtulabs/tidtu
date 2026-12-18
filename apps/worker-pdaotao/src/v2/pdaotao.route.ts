import * as pdaotaoV2 from "v2/pdaotao.controller";
import { Hono } from "hono";

const router = new Hono();
router.get("/exams", pdaotaoV2.getExamList);
router.get("/exams/status", pdaotaoV2.getExamListStatus);
router.post("/exam-list/cache/invalidate", pdaotaoV2.invalidateExamListCache);
router.get("/exams/:examId/download", pdaotaoV2.downloadExamFile);

export default router;
