import {
  type AiChatRequest,
  type AiErrorCode,
  type AiStatusResponse,
} from './ai-contract'

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'
const DEFAULT_TIMEOUT_MS = 35_000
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
          const flags = [
            e.id ? `id=${e.id}` : '',
            e.fixed ? '고정' : '',
            e.done ? '완료' : '',
          ].filter(Boolean).join(', ')
          return `- ${when} | ${e.title}${flags ? ` [${flags}]` : ''}`
        })
        .join('\n')
    : '(해당 기간 등록된 일정 없음)'

  const activePlanText = req.activePlan
    ? [
        '',
        `직전 미확정 추천안(${req.activePlan.name}):`,
        ...req.activePlan.items.map((item) => {
          const when = item.timeKind === 'timed' ? `${item.date} ${item.startTime}~${item.endTime}` : `${item.date} (${item.timeKind === 'unscheduled' ? '시간 미정' : '종일'})`
          return `- ${when} | ${item.title}${item.details ? ` · ${item.details}` : ''}${item.sourceEventId ? ` [sourceEventId=${item.sourceEventId}]` : ''}`
        }),
      ].join('\n')
    : ''

  return [
    '너는 일정 관리 웹서비스 "짜줘"의 AI 비서야.',
    '말투는 친근하고 다정한 반말을 사용해.',
    `오늘 날짜: ${req.today}`,
    `사용자가 보고 있는 기준 날짜: ${req.baseDate}`,
    '',
    '아래 기존 일정(관련 기간만 전달됨)을 참고해:',
    eventsText,
    activePlanText,
    '',
    '반드시 다음 5가지 intent 중 하나를 정확히 선택해서 JSON으로만 응답해:',
    '1. "advice": 단순 상담, 일상 대화, 식사/컨디션 고민 등. items=[], options=[].',
    '2. "question": 날짜, 오전/오후, 제목, 시작·종료 시각, 학습 수준/가용 시간, 또는 "그날"처럼 지시 대상이 모호해 임의로 정하면 안 되는 경우. reply에 친절하게 추가 질문. items=[], options=[].',
    '3. "draft": 사용자가 직접 말한 단일/다중 일정 추출(예: "12월 28,29,30일 오후 1~6시 기발자 과정"). items에 담고 options=[].',
    '4. "plan": 하루 계획 생성(식사·준비·이동·휴식 버퍼 고려, 구체적 할 일 분해), 목표·마감일 기반 장기 계획 생성(날짜별 구체 활동과 분량), 또는 직전 미확정 추천안의 조건 수정·재추천. 여러 접근이 가능하면 options에 A안·B안(최대 2개)과 각각의 추천 이유(reason)를 넣어. items는 비워도 됨.',
    '5. "reschedule": 사용자가 명시적으로 미완료 일정 재배치를 요청할 때만 사용! [고정]이나 [완료]가 없는 기존 일정의 id를 sourceEventId에 넣어 새 날짜·시간을 items로 제안해. [고정]·[완료] 일정은 절대 옮기지 마. 확정 전까지 기존 일정은 바뀌지 않으므로 확인 후 "캘린더에 추가" 버튼을 눌러달라고 안내해.',
    '',
    '시간·날짜·장기 계획·예외 규칙:',
    '- 여러 날짜에 같은 시간이 걸리면 날짜별로 항목을 분리해.',
    '- 연도가 생략되면 기준 날짜 흐름에 맞게 계산해(예: 2026년 12월 기준 "31일이랑 1월 1일" -> 2026-12-31, 2027-01-01).',
    '- 시간이 지정되면 timeKind="timed"로 하고 startTime과 endTime을 반드시 24시간 "HH:MM" 5글자(예: "13:00", "18:00")로만 넣어. 초·타임존·한글 금지.',
    '- timeKind가 "unscheduled" 또는 "allDay"면 startTime과 endTime은 반드시 빈 문자열 ""로 넣어.',
    '- 자정을 넘기는 일정은 endDate를 다음 날짜로 두고 하나의 항목으로 표현해.',
    '- 하루 계획에서 불확실한 이동 시간은 details에 "(추정)"으로 표시하거나 필요하면 질문해. 준비물은 일정·대화 맥락에서 유추할 수 있는 범위만 가볍게 details에 적어(실시간 날씨·지도 조회 불가).',
    '- 장기 계획의 미래 날짜에 임의 제한을 두지 마. 기간이 7일을 넘으면 우선 첫 최대 7일 분량만 생성하고, 남은 기간은 continuation({nextStartDate, endDate, label})에 넣어 다음 기간을 이어서 생성할 수 있게 해. 시간이 부족하면 부족한 분량을 reply에 솔직히 설명하고 조정을 요청해.',
    '- 기존 일정·고정 일정과 겹치지 않는 시간을 우선 추천하고, 불가피하게 겹치면 reply나 reason에 알려줘.',
    '- category는 study, work, job, personal, health, exam 중 하나를 골라.',
    '- 예시 item: {"title":"토익 단어 암기","date":"2026-12-30","timeKind":"timed","startTime":"09:00","endTime":"10:00","category":"study","details":"Day 1 단어 50개"}',
    '- 모든 초안은 사용자가 확인 후 "캘린더에 추가" 버튼을 눌러야만 반영돼.',
  ].join('\n')
}

const PLAN_ITEM_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    date: { type: 'STRING', description: '시작 날짜 YYYY-MM-DD (예: 2026-12-28)' },
    endDate: { type: 'STRING', description: '종료 날짜 YYYY-MM-DD (선택)' },
    timeKind: { type: 'STRING', enum: ['timed', 'allDay', 'unscheduled'] },
    startTime: { type: 'STRING', description: 'timed면 24시간 HH:MM (예: "13:00"). allDay/unscheduled면 ""' },
    endTime: { type: 'STRING', description: 'timed면 24시간 HH:MM (예: "18:00"). allDay/unscheduled면 ""' },
    category: { type: 'STRING', enum: ['study', 'work', 'job', 'personal', 'health', 'exam'] },
    details: { type: 'STRING', description: '구체적 실행 분량, 준비물, 이동 추정 등' },
    sourceEventId: { type: 'STRING', description: 'reschedule일 때만 기존 미완료·비고정 일정의 id' },
  },
  required: ['title', 'date', 'timeKind', 'startTime', 'endTime', 'category'],
} as const

export const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    intent: {
      type: 'STRING',
      enum: ['advice', 'question', 'draft', 'plan', 'reschedule'],
    },
    reply: {
      type: 'STRING',
      description: '친근하고 다정한 한국어 반말 답변',
    },
    items: {
      type: 'ARRAY',
      description: 'draft 또는 reschedule일 때 사용',
      items: PLAN_ITEM_SCHEMA,
    },
    options: {
      type: 'ARRAY',
      description: 'plan일 때 A안/B안 (최대 2개)',
      items: {
        type: 'OBJECT',
        properties: {
          label: { type: 'STRING', description: '예: A안, B안, 수정안' },
          name: { type: 'STRING', description: '예: 집중형, 균형형' },
          reason: { type: 'STRING', description: '추천 이유' },
          items: { type: 'ARRAY', items: PLAN_ITEM_SCHEMA },
        },
        required: ['label', 'name', 'reason', 'items'],
      },
    },
    continuation: {
      type: 'OBJECT',
      description: '장기 계획이 7일을 넘어 분할 생성할 때 남은 기간 안내',
      properties: {
        nextStartDate: { type: 'STRING', description: 'YYYY-MM-DD' },
        endDate: { type: 'STRING', description: 'YYYY-MM-DD' },
        label: { type: 'STRING', description: '예: 1월 6일~1월 12일 이어서 생성' },
      },
      required: ['nextStartDate', 'endDate', 'label'],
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
