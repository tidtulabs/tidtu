import { scrapingData } from "@helpers/cheerio";
import { normalizeEndpoint } from "@helpers/normalize-endpoint";
import { ExamListItem } from "types";

const BASE_URL = "https://pdaotao.duytan.edu.vn/";

export type { ExamListItem };

type GetExamListResult = {
  data: ExamListItem[];
  nextPagination?: string | null;
};

function parseTitleAndTime(input: string) {
  const parts = input
    .split("\n")
    .map((part) => part.trim())
    .filter((part) => part);

  if (!parts[0] || !parts[1]) {
    return { title: null, time: null };
  }

  return {
    title: parts[0],
    time: parts[1].replace(/[()]/g, ""),
  };
}

export const scrapeExamList = async (endpoint: string): Promise<GetExamListResult> => {
  const scraping = await scrapingData(endpoint);

  if (!scraping.success || !scraping.data) {
    throw new Error(scraping.message);
  }
  const listResult: GetExamListResult = {
    data: [],
  };

  const $ = scraping.data;
  const rows = $(".border_main").find("table").find("tr").first();

  rows.each((_, element) => {
    const tds = $(element).find("td").slice(2);

    tds.each((index, tdElement) => {
      const td = $(tdElement);
      const match = /(\d+)/.exec(endpoint);
      const examItem: ExamListItem = {
        examId: "",
        examTitle: "",
        uploadDate: "",
        examDetailsUrl: "",
        isNew: false,
        pagination: match ? parseInt(match[1]) : 1,
        row: index + 1,
      };

      const links = td.find("a");

      links.each((_, linkElement) => {
        const parsed = parseTitleAndTime($(linkElement).text().trim());
        examItem.examTitle = parsed.title || "";
        examItem.uploadDate = parsed.time || "";
        const endpoint = normalizeEndpoint($(linkElement).attr("href") || "");
        examItem.examDetailsUrl = `${BASE_URL}${endpoint}`;

        const idMatch = /ID=(\d+)/.exec(endpoint);
        examItem.examId = idMatch ? idMatch[1] : "";
      });

      const next = td.find("a").last();
      if (next.text().includes(">>")) {
        listResult.nextPagination = normalizeEndpoint(td.find("a").last().attr("href") || "");
      } else {
        listResult.nextPagination = null;
      }

      examItem.isNew = td.find("img").last().attr("src")?.includes("news.gif") || false;

      listResult.data.push(examItem);
    });
  });

  return {
    data: listResult.data.slice(0, -1),
    nextPagination: listResult.nextPagination,
  };
};
