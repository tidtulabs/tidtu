import crypto from "crypto";
import { ScrapedExam } from "types";
import { downloadFile } from "@helpers/download";
import { uploadToR2Node, deleteFromR2Node } from "@storage/r2";
import { logger } from "@lib/logger";
import {
  insertFile,
  upsertExamMetadata,
  updateFileStatus,
  getFileHash,
  getFileStorageKey,
  getDownloadedPendingFiles,
  getFileId,
} from "@db/index";

function md5(buffer: ArrayBuffer | Buffer): string {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(new Uint8Array(buffer));
  return crypto.createHash("md5").update(buf).digest("hex");
}

export async function downloadAndStoreExamFile(exam: ScrapedExam): Promise<{
  fileId: number;
  storageKey: string;
  fileType: string;
  buffer: Buffer;
} | null> {
  const baseUrl = process.env.PDAOTAO_BASE_URL || "https://pdaotao.duytan.edu.vn";

  logger.info({ examId: exam.examId, fileName: exam.fileName }, "exam-file.download.started");
  await updateFileStatus(exam.examId, "downloading");

  const { buffer, fileType, fileSize } = await downloadFile(baseUrl, exam.fileUrl);
  logger.debug({ examId: exam.examId, fileType, fileSize }, "exam-file.download.completed");
  const fileHash = md5(buffer);
  const existingHash = await getFileHash(exam.examId);

  if (existingHash && existingHash === fileHash) {
    const fileId = await getFileId(exam.examId);
    if (fileId) {
      await upsertExamMetadata(exam);
    }
    await updateFileStatus(exam.examId, "done");
    logger.info({ examId: exam.examId, fileName: exam.fileName }, "exam-file.skipped.unchanged");
    return null;
  }

  const storageFileName = `${exam.examId}.${fileType}`;
  const storageKey = `exams/${exam.examId}/${storageFileName}`;

  const contentTypeByFileType: Record<string, string> = {
    pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    xls: "application/vnd.ms-excel",
  };
  const contentType = contentTypeByFileType[fileType] || "application/octet-stream";
  const fileBuffer = Buffer.isBuffer(buffer) ? buffer : Buffer.from(new Uint8Array(buffer));

  const previousStorageKey = await getFileStorageKey(exam.examId);

  await uploadToR2Node(storageKey, fileBuffer, contentType);
  logger.info(
    { examId: exam.examId, fileName: exam.fileName, storageKey, contentType, fileSize },
    "exam-file.upload.completed",
  );

  if (previousStorageKey && previousStorageKey !== storageKey) {
    try {
      await deleteFromR2Node(previousStorageKey);
      logger.info(
        { examId: exam.examId, previousStorageKey, storageKey },
        "exam-file.storage.previous_deleted",
      );
    } catch (error: any) {
      logger.error(
        {
          err: error,
          examId: exam.examId,
          previousStorageKey,
          storageKey,
        },
        "exam-file.storage.previous_delete_failed",
      );
    }
  }

  await upsertExamMetadata(exam);
  const fileId = await insertFile(exam, fileType, fileSize, storageKey, fileHash);

  await updateFileStatus(exam.examId, "downloaded");
  logger.debug({ examId: exam.examId, fileId, storageKey }, "exam-file.stored");

  return { fileId, storageKey, fileType, buffer: fileBuffer };
}

export async function markExamFileDone(examId: string): Promise<void> {
  await updateFileStatus(examId, "done");
}

export async function processExamTask(exam: ScrapedExam): Promise<void> {
  const storedFile = await downloadAndStoreExamFile(exam);
  if (!storedFile) return;

  await markExamFileDone(exam.examId);
  logger.info(
    {
      examId: exam.examId,
      fileName: exam.fileName,
      storageKey: storedFile.storageKey,
      fileType: storedFile.fileType,
    },
    "exam-file.processed",
  );
}

export async function finalizePendingExamFiles(): Promise<void> {
  logger.debug("exam-file.finalize_pending.check");
  try {
    const pendingFiles = await getDownloadedPendingFiles();

    if (pendingFiles && pendingFiles.length > 0) {
      logger.info({ count: pendingFiles.length }, "exam-file.finalize_pending.started");
      let recovered = 0;
      let failed = 0;
      for (const file of pendingFiles) {
        try {
          await markExamFileDone(file.exam_id);
          recovered++;
          logger.info(
            { examId: file.exam_id, fileName: file.file_name },
            "exam-file.finalize_pending.recovered",
          );
        } catch (error: any) {
          failed++;
          logger.error({ err: error, examId: file.exam_id }, "exam-file.finalize_pending.failed");
        }
      }
      logger.info(
        { total: pendingFiles.length, recovered, failed },
        "exam-file.finalize_pending.completed",
      );
    } else {
      logger.debug("exam-file.finalize_pending.none");
    }
  } catch (error: any) {
    logger.error(
      { err: error, cause: (error as any)?.cause?.message || String((error as any)?.cause || "") },
      "exam-file.finalize_pending.check_failed",
    );
  }
}
