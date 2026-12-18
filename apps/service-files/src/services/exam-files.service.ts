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
  getFileR2Key,
  getUploadedFiles,
  getFileId,
} from "@db/index";

function md5(buffer: ArrayBuffer | Buffer): string {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(new Uint8Array(buffer));
  return crypto.createHash("md5").update(buf).digest("hex");
}

export async function downloadAndStoreExamFile(exam: ScrapedExam): Promise<{
  fileId: number;
  r2Key: string;
  fileType: string;
  buffer: Buffer;
} | null> {
  const baseUrl = process.env.PDAOTAO_BASE_URL || "https://pdaotao.duytan.edu.vn";

  logger.info(`Downloading exam: ${exam.fileName || exam.examId} (${exam.examId})`);
  await updateFileStatus(exam.examId, "downloading");

  const { buffer, fileType, fileSize } = await downloadFile(baseUrl, exam.fileUrl);
  logger.debug("Downloaded exam file", { examId: exam.examId, fileType, fileSize });
  const fileHash = md5(buffer);
  const existingHash = await getFileHash(exam.examId);

  if (existingHash && existingHash === fileHash) {
    const fileId = await getFileId(exam.examId);
    if (fileId) {
      await upsertExamMetadata(exam);
    }
    await updateFileStatus(exam.examId, "done");
    logger.info("Exam unchanged, skipped", { examId: exam.examId, fileName: exam.fileName });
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

  const previousStorageKey = await getFileR2Key(exam.examId);

  await uploadToR2Node(storageKey, fileBuffer, contentType);
  logger.info(`Uploaded exam to R2: ${exam.fileName || exam.examId} (${exam.examId})`, {
    storageKey,
    contentType,
    fileSize,
  });

  if (previousStorageKey && previousStorageKey !== storageKey) {
    try {
      await deleteFromR2Node(previousStorageKey);
      logger.info("Deleted outdated R2 file", {
        examId: exam.examId,
        previousStorageKey,
        storageKey,
      });
    } catch (error: any) {
      logger.error("Failed to delete outdated R2 file", {
        examId: exam.examId,
        previousStorageKey,
        storageKey,
        error: error?.message || String(error),
      });
    }
  }

  await upsertExamMetadata(exam);
  const fileId = await insertFile(exam, fileType, fileSize, storageKey, fileHash);

  await updateFileStatus(exam.examId, "downloaded");
  logger.debug("Exam file stored", { examId: exam.examId, fileId, storageKey });

  return { fileId, r2Key: storageKey, fileType, buffer: fileBuffer };
}

export async function markExamFileDone(examId: string): Promise<void> {
  await updateFileStatus(examId, "done");
}

export async function processExamTask(exam: ScrapedExam): Promise<void> {
  const storedFile = await downloadAndStoreExamFile(exam);
  if (!storedFile) return;

  await markExamFileDone(exam.examId);
  logger.info(`Exam processed: ${exam.fileName || exam.examId} (${exam.examId})`, {
    storageKey: storedFile.r2Key,
    fileType: storedFile.fileType,
  });
}

export async function resumePendingExtractions(): Promise<void> {
  logger.debug("Checking for unfinished exam-file tasks");
  try {
    const pendingFiles = await getUploadedFiles();

    if (pendingFiles && pendingFiles.length > 0) {
      logger.info(`Resuming ${pendingFiles.length} pending exam-file task(s)`);
      for (const file of pendingFiles) {
        try {
          await markExamFileDone(file.exam_id);
          logger.info(
            `Recovered pending exam: ${file.file_name || file.exam_id} (${file.exam_id})`,
          );
        } catch (error: any) {
          logger.error("Failed to recover pending exam-file task", {
            examId: file.exam_id,
            error: error?.message || String(error),
          });
        }
      }
    } else {
      logger.debug("No pending exam-file tasks");
    }
  } catch (error: any) {
    logger.error("Failed to check pending exam-file tasks", {
      error: error?.message || String(error),
      cause: (error as any)?.cause?.message || String((error as any)?.cause || ""),
    });
  }
}
