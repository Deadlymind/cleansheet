/** Says why a file could not be opened, and what to do about it. */
import { largestFile } from "@/engine/read";
import { t } from "@/i18n";
import { readableSize } from "@/kit";
import type { Fault } from "@/machine/types";

export function faultText({ problem, detail }: Fault): string {
  switch (problem) {
    case "type":
      return t('"{file}" is not a supported file. Use a CSV (.csv, .tsv, .txt) or Excel (.xlsx, .xls, .ods) file.', { file: detail });
    case "size":
      return t("The file is {size}. CleanSheet handles files up to {limit} in the browser.", { size: readableSize(Number(detail)), limit: readableSize(largestFile) });
    case "empty":
      return t("The file does not contain any data.");
    case "binary":
      return t("This file looks binary, not like a CSV. If it is an Excel workbook, give it an .xlsx extension.");
    case "quotes":
      return t("Could not read the CSV. Check the quotation marks.");
    case "password":
      return t("This workbook is password protected. Remove the password in Excel and try again.");
    case "damaged":
      return t("This file could not be read as an Excel workbook. It may be damaged.");
    case "notBook":
      return t("This file has a {ext} extension but is not a valid Excel workbook. If it is a CSV, rename it to .csv.", { ext: detail });
    case "noSheet":
      return t("The workbook has no worksheets with data.");
    case "unexpected":
      return t("Something went wrong while reading this file. Is it a valid CSV or Excel file?");
  }
}
