import { examFileExtractions } from "db-tidtu-v2/schema";
import { getDb } from "@db/client";
import { withDbRetry } from "../retry";

export async function insertExtractedText(
  fileId: number,
  content: string,
  pageCount: number | null,
  wordCount: number,
): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  await withDbRetry(() =>
    db
      .insert(examFileExtractions)
      .values({
        fileId,
        content,
        pageCount,
        wordCount,
        metaJson: null,
        createdAt: now,
        updatedAt: now,
      })
      .run(),
  );
}
