import {
  type AiChatRequest,
  type AiErrorCode,
  type AiStatusResponse,
} from './ai-contract'

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'
const DEFAULT_TIMEOUT_MS = 25_000
const MODEL_NAME_PATTERN = /^[a-zA-Z0-9._-]+$/

export class AiServerError extends Error {
  constructor(
    public readonly code: AiErrorCode,
    public readonly status: number,
    message: string,
    public readonly retryable: boolean,
  ) {
    super(message)
    this.name = 'AiServerError'
  }
}

export interface GeminiCallOptions {
  env?: NodeJS.ProcessEnv
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

function resolveModel(env: NodeJS.ProcessEnv): string {
  const candidate = env.GEMINI_MODEL?.trim()
  if (candidate && MODEL_NAME_PATTERN.test(candidate)) return candidate
  return DEFAULT_GEMINI_MODEL
}

function redactSecret(text: string, secret?: string): string {
  if (!secret) return text
  return text.split(secret).join('[REDACTED]')
}

export function getAiStatus(env: NodeJS.ProcessEnv = process.env): AiStatusResponse {
  return {
    configured: Boolean(env.GEMINI_API_KEY?.trim()),
    provider: 'gemini',
    model: resolveModel(env),
  }
}

export function buildGeminiSystemPrompt(req: AiChatRequest): string {
  const eventsText = req.events.length
    ? req.events
        .map((e) => {
          const when =
            e.timeKind === 'timed'
              ? `${e.start}~${e.end} ${e.startTime}~${e.endTime}`
              : `${e.start}~${e.end} (${e.timeKind === 'unscheduled' ? '시간 미정' : '종일'})`
          const flags = [e.fixed ? '고정' : '', e.done ? '완료' : ''].filter(Boolean).join(',')
          return `- ${when} | ${e.title}${flags ? ` [${flags}]` : ''}`
        })
        .join('\n')
    : '(해당 기간 등록된 일정 없음)'

  return [
    '너는 일정 관리 웹서비스 "짜줘"의 AI 비서야.',
    '말투는 친근하고 다정한 반말을 사용해.',
    `오늘 날짜: ${req.today}`,
    `사용자가 보고 있는 기준 날짜: ${req.baseDate}`,
    '',
    '아래 기존 일정(관련 기간만 전달됨)을 참고해:',
    eventsText,
    '',
    '반드시 다음 3가지 intent 중 하나를 정확히 선택해서 JSON으로만 응답해:',
    '1. "advice": 단순 상담, 일상 대화, 식사/컨디션 고민 등 일정 등록 요청이 아닌 경우. items는 반드시 빈 배열([]). 상담 문장을 절대 일정 제목으로 만들지 마.',
    '2. "question": 일정 등록이나 수정 의도는 있지만 날짜, 오전/오후, 제목, 시작·종료 시각 등 필수 정보가 불명확한 경우(예: "6시에 미팅 추가해줘"). 임의로 오전/오후·날짜·종료 시각을 추정하지 말고 reply에서 친절하게 추가 질문해. items는 반드시 빈 배열([]).',
    '3. "draft": 날짜와 제목이 분명한 단일/다중 일정 추출 요청인 경우. 추출된 일정은 초안으로만 표시되며 자동 저장되지 않으므로, reply에서 확인 후 "캘린더에 추가" 버튼을 눌러달라고 안내해.',
    '',
    '다중 날짜·시간·연도 경계 규칙:',
    '- 여러 날짜에 같은 시간이 걸리면 날짜별로 항목을 분리해 (예: "12월 28일, 29일, 30일 오후 1~6시 기발자 과정" -> 3개 항목, 각 13:00~18:00).',
    '- 연도가 생략되면 기준 날짜 흐름에 맞게 계산해. 예: 기준 날짜가 2026년 12월이고 "31일이랑 1월 1일 약속"이라고 하면 2026-12-31, 2027-01-01이야.',
    '- 시간이 언급되지 않은 약속/일정은 절대 임의 시각을 넣지 말고 timeKind="unscheduled", startTime/endTime은 생략해.',
    '- "종일", "하루 종일"이라고 명시된 경우만 timeKind="allDay"를 사용해.',
    '- 시간이 지정된 경우 timeKind="timed"로 하고 startTime과 endTime을 모두 반드시 24시간 "HH:MM" 형식(예: "13:00", "18:00")으로만 넣어. 설명·한국어·초·타임존(Z 등)을 절대 붙이지 마. 자정을 넘기는 일정은 endDate를 다음 날짜로 두고 하나의 항목으로 표현해.',
    '- timeKind가 "unscheduled" 또는 "allDay"면 startTime과 endTime은 반드시 빈 문자열 ""로 넣어.',
    '- 예시: [{"title":"기발자 과정","date":"2026-12-28","timeKind":"timed","startTime":"13:00","endTime":"18:00","category":"work"},{"title":"약속","date":"2027-01-01","timeKind":"unscheduled","startTime":"","endTime":"","category":"personal"}]',
    '- category는 study, work, job, personal, health, exam 중 하나를 골라.',
    '- 기존 일정과 겹칠 것 같으면 reply에서 그 사실을 가볍게 알려줘.',
    '- 아직 장기 학습 계획 자동 생성/미완료 자동 재배치 기능은 다음 단계 예정이므로, 단순 상담이나 일정 초안 추출 범위에 맞춰 솔직하고 친절하게 안내해.',
  ].join('\n')
}

export const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    intent: {
      type: 'STRING',
      enum: ['advice', 'question', 'draft'],
    },
    reply: {
      type: 'STRING',
      description: '친근하고 다정한 한국어 반말 답변',
    },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' },
          date: { type: 'STRING', description: '시작 날짜 YYYY-MM-DD (예: 2026-12-28)' },
          endDate: { type: 'STRING', description: '종료 날짜 YYYY-MM-DD (선택, 같으면 생략 가능)' },
          timeKind: { type: 'STRING', enum: ['timed', 'allDay', 'unscheduled'] },
          startTime: { type: 'STRING', description: 'timed면 24시간 HH:MM (예: "13:00"). allDay/unscheduled면 ""' },
          endTime: { type: 'STRING', description: 'timed면 24시간 HH:MM (예: "18:00"). allDay/unscheduled면 ""' },
          category: { type: 'STRING', enum: ['study', 'work', 'job', 'personal', 'health', 'exam'] },
          details: { type: 'STRING' },
        },
        required: ['title', 'date', 'timeKind', 'startTime', 'endTime', 'category'],
      },
    },
  },
  required: ['intent', 'reply', 'items'],
} as const

function stripCodeFence(text: string): string {
  const trimmed = text.trim()
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  return fenced ? fenced[1].trim() : trimmed
}

export async function callGemini(
  req: AiChatRequest,
  options: GeminiCallOptions = {},
): Promise<{ model: string; payload: unknown }> {
  const env = options.env ?? process.env
  const apiKey = env.GEMINI_API_KEY?.trim()
  if (!apiKey) {
    throw new AiServerError(
      'MISSING_API_KEY',
      503,
      '서버에 GEMINI_API_KEY 환경 변수가 설정되지 않았어. API 키를 설정하거나 시연 모드를 이용해 줘.',
      false,
    )
  }

  const model = resolveModel(env)
  const fetchFn = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  const contents = [
    ...req.history.map((msg) => ({
      role: msg.role === 'ai' ? 'model' : 'user',
      parts: [{ text: msg.text }],
    })),
    { role: 'user', parts: [{ text: req.message }] },
  ]

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`

  let response: Response
  try {
    response = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildGeminiSystemPrompt(req) }],
        },
        contents,
        generationConfig: {
          temperature: 0.3,
          responseMimeType: 'application/json',
          responseSchema: GEMINI_RESPONSE_SCHEMA,
        },
      }),
      signal: controller.signal,
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new AiServerError(
        'TIMEOUT',
        504,
        'AI 응답이 지연되고 있어. 잠시 후 다시 시도해 줘. 일반 캘린더 기능은 계속 사용할 수 있어.',
        true,
      )
    }
    throw new AiServerError(
      'NETWORK_ERROR',
      502,
      'AI 서버에 연결하지 못했어. 네트워크 상태를 확인하고 다시 시도해 줘.',
      true,
    )
  } finally {
    clearTimeout(timer)
  }

  if (!response.ok) {
    if (response.status === 429) {
      throw new AiServerError(
        'RATE_LIMIT',
        429,
        'AI 사용 한도를 초과했어. 잠시 후 다시 시도해 줘. 일반 캘린더 기능은 계속 사용할 수 있어.',
        true,
      )
    }
    if (response.status === 404) {
      throw new AiServerError(
        'UPSTREAM_ERROR',
        502,
        `설정한 AI 모델(${model})을 이 API 키에서 사용할 수 없어(NOT_FOUND). .env.local의 GEMINI_MODEL을 사용 가능한 모델(예: ${DEFAULT_GEMINI_MODEL})로 변경하고 서버를 다시 시작해 줘.`,
        false,
      )
    }
    if (response.status === 503) {
      throw new AiServerError(
        'UPSTREAM_ERROR',
        503,
        'AI 서버 요청이 일시적으로 몰리고 있어. 잠시 후 다시 시도해 줘. 일반 캘린더 기능은 계속 사용할 수 있어.',
        true,
      )
    }
    if (response.status === 401 || response.status === 403) {
      throw new AiServerError(
        'AUTH_ERROR',
        502,
        'AI API 인증에 실패했어. 서버의 GEMINI_API_KEY 설정을 확인해 줘.',
        false,
      )
    }
    let upstreamHint = ''
    try {
      const errBody = await response.json() as { error?: { status?: string } }
      if (errBody?.error?.status === 'RESOURCE_EXHAUSTED') {
        throw new AiServerError(
          'RATE_LIMIT',
          429,
          'AI 사용 한도를 초과했어. 잠시 후 다시 시도해 줘. 일반 캘린더 기능은 계속 사용할 수 있어.',
          true,
        )
      }
      if (typeof errBody?.error?.status === 'string') {
        upstreamHint = redactSecret(errBody.error.status, apiKey)
      }
    } catch (inner) {
      if (inner instanceof AiServerError) throw inner
    }
    throw new AiServerError(
      'UPSTREAM_ERROR',
      502,
      upstreamHint
        ? `AI 응답을 받지 못했어 (${upstreamHint}). 잠시 후 다시 시도해 줘.`
        : 'AI 응답을 받지 못했어. 잠시 후 다시 시도해 줘.',
      true,
    )
  }

  let data: {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
  }
  try {
    data = await response.json() as typeof data
  } catch {
    throw new AiServerError(
      'INVALID_RESPONSE',
      502,
      'AI 응답을 해석하지 못했어. 다시 시도해 줘.',
      true,
    )
  }

  const rawText = data.candidates?.[0]?.content?.parts
    ?.map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join('')
    .trim()

  if (!rawText) {
    throw new AiServerError(
      'INVALID_RESPONSE',
      502,
      'AI가 빈 답변을 돌려줬어. 표현을 조금 바꿔서 다시 시도해 줘.',
      true,
    )
  }

  try {
    const parsed: unknown = JSON.parse(stripCodeFence(rawText))
    return { model, payload: parsed }
  } catch {
    throw new AiServerError(
      'INVALID_RESPONSE',
      502,
      'AI 응답 형식이 올바르지 않아. 다시 시도해 줘.',
      true,
    )
  }
}
