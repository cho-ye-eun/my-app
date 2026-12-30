import { NextResponse } from 'next/server'
import {
  type AiChatErrorResponse,
  type AiChatSuccessResponse,
  validateAiPayload,
  validateAiRequest,
} from '@/lib/zz/ai-contract'
import { AiServerError, callGemini, getAiStatus } from '@/lib/zz/gemini-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 45

function jsonError(code: AiChatErrorResponse['code'], status: number, message: string, retryable: boolean) {
  const body: AiChatErrorResponse = { ok: false, code, message, retryable }
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

export async function GET() {
  return NextResponse.json(getAiStatus(), { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return jsonError('INVALID_REQUEST', 400, '요청 본문을 읽지 못했어요.', false)
  }

  let validatedReq
  try {
    validatedReq = validateAiRequest(rawBody)
  } catch (error) {
    return jsonError(
      'INVALID_REQUEST',
      400,
      error instanceof Error ? error.message : '요청 내용을 확인해 주세요.',
      false,
    )
  }

  try {
    const { model, payload } = await callGemini(validatedReq)
    const validated = validateAiPayload(payload, validatedReq.events)
    const body: AiChatSuccessResponse = {
      ok: true,
      mode: 'live',
      model,
      ...validated,
    }
    return NextResponse.json(body, { status: 200, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof AiServerError) {
      return jsonError(error.code, error.status, error.message, error.retryable)
    }
    return jsonError(
      'INVALID_RESPONSE',
      502,
      error instanceof Error ? error.message : 'AI 응답을 검증하지 못했어요. 다시 시도해 주세요.',
      true,
    )
  }
}
