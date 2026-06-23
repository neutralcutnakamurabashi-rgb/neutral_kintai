import { google } from "googleapis";

export function hasSheetsCredentials(): boolean {
  return Boolean(
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON ||
      (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL &&
        process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY),
  );
}

export function getServiceAccountEmail(): string | null {
  try {
    if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
      const parsed = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON) as {
        client_email?: string;
      };
      return parsed.client_email?.trim() || null;
    }

    return process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() || null;
  } catch {
    return null;
  }
}

/** @deprecated use hasSheetsCredentials + resolveSpreadsheetId */
export function isSheetsConfigured(): boolean {
  return hasSheetsCredentials();
}

export function resolveSpreadsheetId(override?: string | null): string {
  const spreadsheetId =
    override?.trim() || process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim();
  if (!spreadsheetId) {
    throw new Error(
      "給与シートが未設定です。月次画面でスプレッドシート URL を登録してください。",
    );
  }
  return spreadsheetId;
}

function getServiceAccountCredentials(): {
  client_email: string;
  private_key: string;
} {
  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    const parsed = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON) as {
      client_email: string;
      private_key: string;
    };
    return parsed;
  }

  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(
    /\\n/g,
    "\n",
  );

  if (!email || !privateKey) {
    throw new Error("Google Sheets 認証情報が不足しています");
  }

  return { client_email: email, private_key: privateKey };
}

export function getSheetsClient() {
  const credentials = getServiceAccountCredentials();
  const auth = new google.auth.JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });

  return google.sheets({ version: "v4", auth });
}

export function getSpreadsheetId(override?: string | null): string {
  return resolveSpreadsheetId(override);
}
