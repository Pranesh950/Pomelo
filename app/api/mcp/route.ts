import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { runWebTool, webTools } from '@/lib/web'

/**
 * A small MCP server over HTTP, so the deployed nanobot can use the same native
 * web tools as the desks: search, page fetch and a real headless browser.
 *
 * Point the nanobot at POST /api/mcp with an Authorization: Bearer MCP_TOKEN
 * header. Without MCP_TOKEN the endpoint refuses every call.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const PROTOCOL_VERSION = '2025-06-18'

type Rpc = {
  jsonrpc?: string
  id?: string | number | null
  method?: string
  params?: Record<string, unknown>
}

type RpcResult = Record<string, unknown> | null

function reply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status })
}

function rpcError(id: string | number | null, code: number, message: string) {
  return { jsonrpc: '2.0', id, error: { code, message } }
}

function authorised(request: Request): boolean {
  const expected = process.env.MCP_TOKEN?.trim()
  if (!expected) return false
  const given = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  if (!given || given.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected))
}

async function handle(rpc: Rpc): Promise<RpcResult> {
  const id = rpc.id ?? null
  if (!rpc.method) return rpcError(id, -32600, 'Invalid request')

  if (rpc.method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion:
          typeof rpc.params?.protocolVersion === 'string' ? rpc.params.protocolVersion : PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'polema-web', version: '1.0.0' },
        instructions:
          'Native web tools for Polema: web_search, fetch_page and browse_page. Reads are public web pages only.',
      },
    }
  }

  if (rpc.method.startsWith('notifications/')) return null

  if (rpc.method === 'ping') return { jsonrpc: '2.0', id, result: {} }

  if (rpc.method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        tools: webTools().map((item) => ({
          name: item.name,
          description: item.description,
          inputSchema: item.inputSchema,
        })),
      },
    }
  }

  if (rpc.method === 'tools/call') {
    const params = (rpc.params ?? {}) as { name?: unknown; arguments?: unknown }
    const name = String(params.name ?? '')
    const args =
      params.arguments && typeof params.arguments === 'object'
        ? (params.arguments as Record<string, unknown>)
        : {}
    try {
      const text = await runWebTool(name, args)
      return {
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text }], isError: false },
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message.split('\n')[0].slice(0, 240) : 'unknown error'
      return {
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: `The ${name} tool failed: ${message}` }], isError: true },
      }
    }
  }

  return rpcError(id, -32601, `Unknown method: ${rpc.method}`)
}

export async function POST(request: Request) {
  if (!process.env.MCP_TOKEN?.trim()) {
    return reply({ error: 'MCP is off. Set MCP_TOKEN on this project to enable it.' }, 503)
  }
  if (!authorised(request)) {
    return reply({ error: 'Unauthorized' }, 401)
  }

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return reply(rpcError(null, -32700, 'Parse error'))
  }

  if (Array.isArray(payload)) {
    const results = await Promise.all(payload.map((item) => handle(item as Rpc)))
    return reply({ jsonrpc: '2.0', id: null, result: results.filter(Boolean) })
  }

  const result = await handle(payload as Rpc)
  if (!result) return new NextResponse(null, { status: 202 })
  return reply(result)
}

export async function GET() {
  return reply(
    {
      error: 'This MCP server answers POST requests only.',
      hint: 'POST JSON-RPC messages to /api/mcp with Authorization: Bearer MCP_TOKEN.',
      tools: webTools().map((item) => item.name),
    },
    405,
  )
}
