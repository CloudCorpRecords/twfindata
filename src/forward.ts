/**
 * twfindata core: a forwarding client for the hosted
 * MCP server at https://fininfostation.com/mcp.
 *
 * No data of the upstream service lives on this machine.
 * tools/list is answered from the literal definitions
 * below, which reproduce a live capture of the upstream
 * server word for word (name, title where captured,
 * description and inputSchema exactly as captured). A
 * tools/call travels upstream over a streamable-HTTP
 * JSON-RPC session: an initialize POST, a
 * notifications/initialized POST, then the tools/call
 * POST, carrying the Mcp-Session-Id response header on
 * later requests when the upstream issues one. The
 * session opens lazily on the first forwarded call and
 * is reused for the client's lifetime.
 *
 * The endpoint is pinned to https://fininfostation.com/mcp
 * and may be replaced with the TWFINDATA_MCP_URL
 * environment variable (that override is a labelled
 * reconstruction). The registry record declares NO
 * headers on the remote: no auth header is ever sent,
 * under any environment.
 *
 * A successful upstream result is returned exactly as
 * received, isError flag and extra fields included.
 * Failures — an upstream JSON-RPC error, a non-2xx
 * status, a body that cannot be parsed, or a fetch
 * that throws or times out — become an isError result
 * whose text begins with `twfindata error:` (that
 * rendering is a labelled reconstruction). Replies may
 * be plain JSON or SSE (`data:` lines); the JSON-RPC
 * message whose id matches the request wins.
 */
import type {
  FetchFn,
  FetchResponseLike,
  ForwardDeps,
  ToolArgs,
  ToolDef,
  ToolResult,
} from "./types.js";

export const VERSION = "0.1.0";

export const DEFAULT_ENDPOINT_URL = "https://fininfostation.com/mcp";

export const DEFAULT_TIMEOUT_MS = 30000;

export const PROTOCOL_VERSION = "2025-03-26";

/* ------------------------------------------------------------------ */
/* Tool definitions (tools/list literals, verbatim from the live       */
/* capture in harness/fixtures/fininfostation-tools.json;        */
/* generated programmatically by parsing and re-serialising the        */
/* fixture JSON, never retyped)                                        */
/* ------------------------------------------------------------------ */

export const TOOL_DEFS: ToolDef[] = [
  {
    "description": "以一段查詢字串搜尋本站的 ETF、台股、基金與資料集，回傳可引用的清單（id／title／url）。id 可交給 fetch 取完整內容。A single query string; returns citable results for Taiwan ETFs, stocks, funds and datasets.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "query": {
          "type": "string",
          "description": "A single query string."
        }
      },
      "required": [
        "query"
      ],
      "additionalProperties": false
    },
    "name": "search",
    "title": "搜尋（ChatGPT connector 契約）"
  },
  {
    "description": "以 search 回傳的 id 取該筆的完整內容（id／title／text／url／metadata）。A string which is a unique identifier for the search document.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "A string which is a unique identifier for the search document."
        }
      },
      "required": [
        "id"
      ],
      "additionalProperties": false
    },
    "name": "fetch",
    "title": "取完整內容（ChatGPT connector 契約）"
  },
  {
    "description": "台灣加權指數（TAIEX）最新官方收盤、市場廣度（漲跌家數）、台股情緒分數、台指選擇權 Put/Call 比一次取得。Taiwan market snapshot: TAIEX close, breadth, sentiment, PCR.",
    "inputSchema": {
      "type": "object",
      "properties": {},
      "additionalProperties": false
    },
    "name": "taiwan_market_overview",
    "title": "台股市場總覽"
  },
  {
    "description": "以代號查台灣上市 ETF：名稱/發行投信/追蹤指數/市價/折溢價/費用率等基本資料。Look up a Taiwan-listed ETF by code (e.g. 0050).",
    "inputSchema": {
      "type": "object",
      "properties": {
        "code": {
          "type": "string",
          "description": "ETF 代號，如 0050、00878"
        }
      },
      "required": [
        "code"
      ],
      "additionalProperties": false
    },
    "name": "etf_lookup",
    "title": "ETF 查詢"
  },
  {
    "description": "取 ETF 每日收盤價序列（預設近 12 個月、可調 months 1-120）。Daily close history for a Taiwan ETF.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "code": {
          "type": "string",
          "description": "The code argument for etf_price_history. Type: string."
        },
        "months": {
          "type": "number",
          "description": "回看月數，預設 12、上限 120"
        }
      },
      "required": [
        "code"
      ],
      "additionalProperties": false
    },
    "name": "etf_price_history",
    "title": "ETF 價格歷史"
  },
  {
    "description": "以代號或名稱關鍵字查台灣可銷售基金（境內投信/境外/期信）：最新淨值/淨值日/幣別/類型/總代理/今年以來報酬。Search Taiwan-distributed funds by code or name keyword.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "query": {
          "type": "string",
          "description": "基金代號（如 T1104Y）或名稱關鍵字（如 摩根 科技）"
        }
      },
      "required": [
        "query"
      ],
      "additionalProperties": false
    },
    "name": "fund_lookup",
    "title": "基金查詢"
  },
  {
    "description": "取基金每日淨值序列（預設近 12 個月、可調 months 1-120；境內主級別最深約 10 年）。Daily NAV history for a fund.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "code": {
          "type": "string",
          "description": "The code argument for fund_nav_history. Type: string."
        },
        "months": {
          "type": "number",
          "description": "The months argument for fund_nav_history. Type: number."
        }
      },
      "required": [
        "code"
      ],
      "additionalProperties": false
    },
    "name": "fund_nav_history",
    "title": "基金淨值歷史"
  },
  {
    "description": "台股情緒綜合分數（本站自製中性參考、含分項）。不含美股 CNN Fear & Greed（站主裁決不透過 MCP 再散布 CNN 資料，見 /us-sentiment 的公開指標原始值）。Taiwan market sentiment (self-made neutral reference); no CNN F&G.",
    "inputSchema": {
      "type": "object",
      "properties": {},
      "additionalProperties": false
    },
    "name": "market_sentiment",
    "title": "市場情緒"
  },
  {
    "description": "國發會景氣燈號：最新月燈號/綜合分數/9 項構成指標逐項檢查值與分數/下期發布日（官方預告）。NDC business climate signal with all 9 components.",
    "inputSchema": {
      "type": "object",
      "properties": {},
      "additionalProperties": false
    },
    "name": "business_climate",
    "title": "景氣對策信號"
  },
  {
    "description": "主要貨幣即期匯率（多源交叉：ECB/台銀）含當日與近 1 週/1 月/3 月變化；可指定 pair（如 USD/TWD）。Spot FX rates with multi-period changes.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "pair": {
          "type": "string",
          "description": "貨幣對，如 USD/TWD；省略＝全部"
        }
      },
      "additionalProperties": false
    },
    "name": "fx_rates",
    "title": "匯率"
  },
  {
    "description": "列出本站「資料形狀 × 資料集」登錄表：有哪些 point（單值）／series（時間序列）／table（表格）／query（條件篩選＋群體聚合）資料集，各自的單位、識別碼種類、來源與深連結；query 母體另附可用欄位、運算子與可排序鍵。先呼叫本工具，即可組合出後續查詢。Catalog of datasets by shape (point/series/table/query) — call this first to compose queries.",
    "inputSchema": {
      "type": "object",
      "properties": {},
      "additionalProperties": false
    },
    "name": "data_catalog",
    "title": "資料型錄"
  },
  {
    "description": "取「一個標的 × 一個欄位 × 一個時點」的單值，如 0050 的折溢價、基金最新淨值、USD/TWD 匯率、景氣對策信號綜合分數。dataset 取自 data_catalog 的 point 清單；回應必附單位、資料日與來源。Single current value for one security and field.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "dataset": {
          "type": "string",
          "description": "資料集，如 etf.premium／fund.nav／fx.rate（見 data_catalog）"
        },
        "id": {
          "type": "string",
          "description": "標的識別碼，如 0050／T1104Y／USD/TWD；可加前綴消歧義，如 etf:0050、fund:T1104Y"
        }
      },
      "required": [
        "dataset"
      ],
      "additionalProperties": false
    },
    "name": "data_point",
    "title": "單值查詢（point）"
  },
  {
    "description": "取「一個標的 × 一個欄位 × 一段時間」的時間序列，如 ETF 日收盤、基金淨值歷史。每點只有日期與值；資料缺口會以 gapNote 誠實標示、不靜默補值。Time series for one security and field.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "dataset": {
          "type": "string",
          "description": "資料集，如 etf.close／fund.nav（見 data_catalog）"
        },
        "id": {
          "type": "string",
          "description": "標的識別碼，如 0050、T1104Y"
        },
        "months": {
          "type": "number",
          "description": "回看月數，預設 12、上限 120"
        }
      },
      "required": [
        "dataset",
        "id"
      ],
      "additionalProperties": false
    },
    "name": "data_series",
    "title": "時間序列（series）"
  },
  {
    "description": "取「一個標的的多列資料」，如 ETF 全成分股與權重、景氣對策信號 9 項構成指標、主要貨幣對一覽。回應含欄位定義（columns）與列（rows），截斷時標 truncated。Multi-row table for one security.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "dataset": {
          "type": "string",
          "description": "資料集，如 etf.holdings／fx.pairs／market.climate.components（見 data_catalog）"
        },
        "id": {
          "type": "string",
          "description": "標的識別碼；母體級表格（如 fx.pairs）免填"
        },
        "limit": {
          "type": "number",
          "description": "回列上限，預設與上限皆為 200"
        }
      },
      "required": [
        "dataset"
      ],
      "additionalProperties": false
    },
    "name": "data_table",
    "title": "表格（table）"
  },
  {
    "description": "對一個母體下條件篩出一組標的，並對整組計算聚合統計（count／coverage／min／max／mean／median／sum），如「費用率 0.4% 以下的被動 ETF，其費用率中位數」。where 語法為「欄位 運算子 值」以 and 連接（例 fee<=0.4 and type=passive）。回應必附母體大小 population 與欄位覆蓋率 coverage（有幾檔真的有這個欄位）。注意：績效欄位可用於 where 篩選與聚合統計，但不得作為排序鍵——排序即排名，本站不對個別商品做推薦。Filter a universe and aggregate over the matched set.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "universe": {
          "type": "string",
          "description": "母體，如 etf.tw（見 data_catalog）"
        },
        "where": {
          "type": "string",
          "description": "條件式，如 fee<=0.4 and type=passive；省略＝全母體"
        },
        "aggregate": {
          "type": "string",
          "description": "聚合，如 median:fee,count（逗號分隔、最多 4 個）"
        },
        "sort": {
          "type": "string",
          "description": "排序鍵，只接受中性鍵 code／name／holders（規模/受益人數），不接受績效欄位"
        },
        "limit": {
          "type": "number",
          "description": "sample 回列數，預設 10、上限 20"
        }
      },
      "required": [
        "universe"
      ],
      "additionalProperties": false
    },
    "name": "data_query",
    "title": "條件查詢與群體聚合（query）"
  }
];

export const TOOL_NAMES = TOOL_DEFS.map((t) => t.name);

/** Whether `name` belongs to the captured surface. */
export function isKnownTool(name: string): boolean {
  return TOOL_NAMES.includes(name);
}

/* ------------------------------------------------------------------ */
/* Forwarding client                                                   */
/* ------------------------------------------------------------------ */

function errorResult(detail: string): ToolResult {
  return {
    content: [{ type: "text", text: `twfindata error: ${detail}` }],
    isError: true,
  };
}

function rpcErrorMessage(error: unknown): string {
  if (error !== null && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message !== "") return message;
    return JSON.stringify(error);
  }
  return String(error);
}

/**
 * Read a JSON-RPC response body, tolerating SSE framing.
 * Returns the message whose id matches `expectedId` when
 * present, otherwise the last parseable message, otherwise
 * null when nothing in the body parses.
 */
export function parseRpcBody(
  text: string,
  expectedId?: number,
): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const candidates: Record<string, unknown>[] = [];
  const tryPush = (payload: string): void => {
    try {
      const parsed: unknown = JSON.parse(payload);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        candidates.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Not a JSON payload; skip this candidate.
    }
  };
  if (trimmed.includes("data:")) {
    for (const line of trimmed.split("\n")) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice("data:".length).trim();
      if (payload !== "" && payload !== "[DONE]") tryPush(payload);
    }
  } else {
    tryPush(trimmed);
  }
  if (candidates.length === 0) return null;
  if (expectedId !== undefined) {
    const match = candidates.find((c) => c.id === expectedId);
    if (match !== undefined) return match;
  }
  return candidates[candidates.length - 1];
}

async function defaultFetch(
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
): Promise<FetchResponseLike> {
  return fetch(url, init) as unknown as FetchResponseLike;
}

/**
 * A forwarding client holding a single upstream session,
 * opened lazily on first use and reused from then on
 * (for the process lifetime in the MCP server, or for a
 * single invocation in the CLI).
 */
export class TwfindataClient {
  private readonly deps: ForwardDeps;
  private sessionId: string | null = null;
  private ready = false;
  private sessionPromise: Promise<void> | null = null;
  private idCounter = 0;

  constructor(deps: ForwardDeps = {}) {
    this.deps = deps;
  }

  private fetchFn(): FetchFn {
    return this.deps.fetchFn ?? defaultFetch;
  }

  private endpointUrl(): string {
    if (this.deps.url && this.deps.url.trim() !== "") return this.deps.url.trim();
    const raw = (this.deps.env ?? process.env).TWFINDATA_MCP_URL;
    if (raw && raw.trim() !== "") return raw.trim();
    return DEFAULT_ENDPOINT_URL;
  }

  private timeoutMs(): number {
    if (typeof this.deps.timeoutMs === "number" && this.deps.timeoutMs > 0) {
      return this.deps.timeoutMs;
    }
    return DEFAULT_TIMEOUT_MS;
  }

  private nextId(): number {
    this.idCounter += 1;
    return this.idCounter;
  }

  private async post(
    body: unknown,
    withSession: boolean,
  ): Promise<FetchResponseLike> {
    // The registry record declares NO headers on the remote:
    // no Authorization (or any other auth) header is ever sent.
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (withSession && this.sessionId !== null) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs());
    try {
      return await this.fetchFn()(this.endpointUrl(), {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async ensureSession(): Promise<void> {
    if (this.ready) return;
    if (this.sessionPromise === null) {
      this.sessionPromise = (async () => {
        const initId = this.nextId();
        const initRes = await this.post(
          {
            jsonrpc: "2.0",
            id: initId,
            method: "initialize",
            params: {
              protocolVersion: PROTOCOL_VERSION,
              capabilities: {},
              clientInfo: { name: "twfindata", version: VERSION },
            },
          },
          false,
        );
        const sessionId = initRes.headers.get("mcp-session-id");
        if (sessionId) this.sessionId = sessionId;
        const initText = await initRes.text();
        const initParsed = parseRpcBody(initText, initId);
        if (initParsed !== null && initParsed.error) {
          throw new Error(rpcErrorMessage(initParsed.error));
        }
        if (initRes.status < 200 || initRes.status >= 300) {
          throw new Error(`HTTP ${initRes.status}`);
        }
        if (initParsed === null && initText.trim() !== "") {
          throw new Error("malformed response");
        }
        const initializedRes = await this.post(
          { jsonrpc: "2.0", method: "notifications/initialized" },
          true,
        );
        try {
          await initializedRes.text();
        } catch {
          // Nothing needed from the notification response body.
        }
        this.ready = true;
      })();
    }
    try {
      await this.sessionPromise;
    } catch (err) {
      this.sessionPromise = null;
      this.sessionId = null;
      throw err;
    }
  }

  /** Forward one tool call; upstream failures come back as isError results. */
  async callTool(name: string, args: ToolArgs): Promise<ToolResult> {
    try {
      await this.ensureSession();
    } catch (err) {
      return errorResult(err instanceof Error ? err.message : String(err));
    }

    const callId = this.nextId();
    let callRes: FetchResponseLike;
    try {
      callRes = await this.post(
        {
          jsonrpc: "2.0",
          id: callId,
          method: "tools/call",
          params: { name, arguments: args ?? {} },
        },
        true,
      );
    } catch (err) {
      return errorResult(
        `request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const parsed = parseRpcBody(await callRes.text(), callId);
    if (parsed !== null && parsed.error) {
      return errorResult(rpcErrorMessage(parsed.error));
    }
    if (callRes.status < 200 || callRes.status >= 300) {
      return errorResult(`HTTP ${callRes.status}`);
    }
    if (parsed === null) return errorResult("malformed response");
    const result = parsed.result as ToolResult | undefined;
    if (result === undefined || result === null || typeof result !== "object") {
      return errorResult("malformed response");
    }
    // Hand the upstream result back exactly as received.
    return result;
  }
}

/** Build a forwarding client; tests inject a fake fetch and env through deps. */
export function createClient(deps: ForwardDeps = {}): TwfindataClient {
  return new TwfindataClient(deps);
}

/** One-shot helper: a fresh client for a single call (the CLI path). */
export async function callTool(
  name: string,
  args: ToolArgs,
  deps: ForwardDeps = {},
): Promise<ToolResult> {
  return new TwfindataClient(deps).callTool(name, args);
}
