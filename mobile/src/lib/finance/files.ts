import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

import { API_URL } from "~/lib/api/client";
import { getToken } from "~/lib/api/token";

// Downloads a file the API sends as-is (the finance export) to the cache and hands it to Android's share sheet.
export async function shareApiFile(path: string, query: Record<string, string>, fileName: string): Promise<void> {
  const url = new URL(`/api/v1${path}`, API_URL);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  const token = await getToken();
  const file = await File.downloadFileAsync(url.toString(), new File(Paths.cache, fileName), {
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "X-Timezone": Intl.DateTimeFormat().resolvedOptions().timeZone },
    idempotent: true,
  });
  if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing isn't available on this device.");
  await Sharing.shareAsync(file.uri, { dialogTitle: fileName });
}
