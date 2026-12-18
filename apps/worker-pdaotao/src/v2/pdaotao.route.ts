import * as pdaotaoV2 from "v2/pdaotao.controller";
import { Hono } from "hono";

const router = new Hono();
router.get("/exams", pdaotaoV2.getExamList);
router.get("/exams/status", pdaotaoV2.getExamListStatus);
router.get("/exams/:examId/download", pdaotaoV2.fetchExamDownloadLink);

export default router;
