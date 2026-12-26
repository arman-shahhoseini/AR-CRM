import { createKimiGateway, listModels, type ModelList } from "./ai-client";

let cachedGateway: ReturnType<typeof createKimiGateway> | undefined;
let cachedModels: { at: number; data: ModelList } | undefined;

export function kimiGw(modelId: string) {
  cachedGateway ??= createKimiGateway();
  return cachedGateway(modelId);
}

export async function getAvailableModels(force = false): Promise<ModelList> {
  if (!force && cachedModels && Date.now() - cachedModels.at < 5 * 60 * 1000) {
    return cachedModels.data;
  }
  const data = await listModels();
  cachedModels = { at: Date.now(), data };
  return data;
}

export async function getDefaultModelId(): Promise<string> {
  const { defaultModelId } = await getAvailableModels();
  return defaultModelId;
}

export function isGatewayEnvPresent(): boolean {
  return Boolean(process.env.KIMI_AGENTGW_BASE_URL && process.env.KIMI_AGENTGW_API_KEY);
}
