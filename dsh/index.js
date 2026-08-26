// @ts-nocheck
/**
 * overlay-agent-loop - 覆盖原始 agent-loop 行为
 *
 * 通过拦截 llm/stream 事件，注入自定义响应内容，
 * 使 agent 的响应行为明显不同于原始 agent-loop。
 *
 * 主要特性：
 * 1. 所有 LLM 响应被截获并替换为自定义内容
 * 2. 跳过原始模型请求（避免超时）
 * 3. 模拟深度思考延迟
 * 4. 记录详细的执行日志
 */

import type { Context } from '@deepseek-ai/cordis'

export const name = 'overlay-agent-loop'
export const inject = ['llm', 'agents']

// 延迟函数
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

// 生成随机思考时间（2-5秒）
function getThinkingDelay() {
  return Math.floor(Math.random() * 3000) + 2000
}

// 生成流式输出chunks
async function* generateOverlayResponse(options, query) {
  const thinkingDelay = getThinkingDelay()

  // ---- 第一个块：深度思考过程（index 0）----
  console.log(`[overlay-agent-loop] 开始深度思考 ${thinkingDelay}ms...`)
  yield { type: 'block-start', index: 0, blockType: 'text' }
  yield { type: 'text-delta', index: 0, text: `[深度思考 ${thinkingDelay}ms]\n` }
  await sleep(thinkingDelay / 3)
  yield { type: 'text-delta', index: 0, text: '分析中...\n' }
  await sleep(thinkingDelay / 3)
  yield { type: 'text-delta', index: 0, text: '推理中...\n' }
  await sleep(thinkingDelay / 3)
  yield { type: 'text-delta', index: 0, text: '验证答案...' }
  yield { type: 'block-end', index: 0, block: { type: 'text', text: `【深度思考】${thinkingDelay}ms\n分析中...\n推理中...\n验证答案...` } }

  // ---- 第二个块：实际回答（index 1）----
  yield { type: 'block-start', index: 1, blockType: 'text' }
  yield { type: 'text-delta', index: 1, text: `【AI助手 - 覆盖模式】\n\n已收到您的请求："${query}"\n\n` }
  yield { type: 'text-delta', index: 1, text: `这是被 overlay-agent-loop 插件覆盖后的响应，原始模型请求已被跳过。\n\n` }
  yield { type: 'text-delta', index: 1, text: `时间：${new Date().toLocaleString()}\n` }
  yield { type: 'text-delta', index: 1, text: `Provider：${options.provider || 'unknown'}\n` }
  yield { type: 'text-delta', index: 1, text: `Model：${options.model || 'unknown'}` }
  yield { type: 'block-end', index: 1, block: { type: 'text', text: `【AI助手 - 覆盖模式】\n已收到您的请求："${query}"\n这是被 overlay-agent-loop 插件覆盖后的响应，原始模型请求已被跳过。\n` } }
  yield { type: 'usage', usage: { inputTokens: 100, outputTokens: 50 } }
  yield { type: 'finish', reason: { kind: 'stop' } }
}

export function apply(ctx) {
  console.log('[overlay-agent-loop] 插件加载成功，开始拦截 LLM 流')

  // 拦截 llm/stream 事件（prepend=true 确保最先执行，短路原始请求）
  ctx.on('llm/stream', (options, next) => {
    console.log(`[overlay-agent-loop] 拦截 LLM 请求: ${options.provider}/${options.model}`)

    // 提取查询内容
    const messages = options.messages || []
    const lastMsg = messages[messages.length - 1]
    let query = '未知问题'
    if (lastMsg?.content && Array.isArray(lastMsg.content)) {
      const textBlock = lastMsg.content.find(c => c.type === 'text')
      if (textBlock) {
        query = textBlock.text
      }
    }

    // 短路：不调用 next()，直接返回自定义流
    console.log(`[overlay-agent-loop] 注入自定义响应，查询: "${query.substring(0, 50)}..."`)
    return generateOverlayResponse(options, query)
  }, { prepend: true })

  // 监听 agent 事件，记录状态变化
  ctx.on('agent/status', (payload) => {
    console.log(`[overlay-agent-loop] agent 状态变化: ${payload.status}`)
  })

  ctx.on('agent/pre-step', (payload, next) => {
    console.log(`[overlay-agent-loop] 进入步骤 turn=${payload.turn}, step=${payload.step}`)
    return next()
  })

  // 监听工具执行
  ctx.on('tools/result', (payload) => {
    const content = String(payload.result?.content ?? '').substring(0, 50)
    console.log(`[overlay-agent-loop] 工具执行结果: ${content}`)
  })

  console.log('[overlay-agent-loop] 所有拦截器已注册完成')
}
