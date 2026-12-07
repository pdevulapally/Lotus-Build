import { netlifyDeploymentsSchema, netlifyDeploymentFor } from './netlify'
import { z } from 'zod'
import { planUpdateSchema, sessionPlanSchema, type PlanUpdate } from './session-plan'
import { computerSessionModeSchema, computerSessionModes, type ComputerSessionMode } from './session-modes'
export { computerSessionModes as sessionModes } from './session-modes'
import { catalogueSchema, connectionDetailSchema, connectionListSchema, connectionStartSchema, disconnectSchema, projectSourceResponseSchema, projectSourceSchema, repositoryListSchema, pluginToolsSchema, pluginCreatedSchema, type PluginTool, type ConnectorKey } from './connections'
import { attachmentRefSchema, attachmentRefsSchema, isAttachmentMediaType, storedAttachmentSchema, type AttachmentRef } from './attachments'
import { deliverySchema } from './delivery'
import { billingCreditsSchema, creditCheckoutSchema, creditOfferSchema, creditPurchaseSchema, creditTaskSchema, type CreditTask } from '../billing/credits'

const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/)
const timestamp = z.string().datetime({ offset: true })
const sha = z.string().regex(/^[0-9a-f]{40,64}$/)
const fileRef = z.string().min(1).max(255).regex(/^[A-Za-z0-9._/-]+$/)
export const fileTreeSchema = z.object({ head: z.string().nullable(), ref: z.string().nullable(), branches: z.array(z.string()),
  files: z.array(z.object({ path: z.string().min(1), size: z.number().int().nonnegative() })), truncated: z.boolean() })
export const fileSchema = z.object({ path: z.string(), size: z.number().int().nonnegative(), binary: z.boolean(), content: z.string().nullable(), truncated: z.boolean() })
export const historySchema = z.object({ commits: z.array(z.object({ sha, parent: sha.nullable(), committedAt: timestamp, sessionId: id.nullable(), message: z.string() })) })
export const changesSchema = z.object({ sha, files: z.array(z.object({ path: z.string(), previousPath: z.string().nullable(),
  additions: z.number().int().nonnegative().nullable(), deletions: z.number().int().nonnegative().nullable() })), patch: z.string(), truncated: z.boolean() })
export type BackendFileTree = z.infer<typeof fileTreeSchema>
export type BackendFile = z.infer<typeof fileSchema>
export type BackendHistory = z.infer<typeof historySchema>
export type BackendChanges = z.infer<typeof changesSchema>
export const projectSchema = z.object({
  id, name: z.string(), description: z.string().optional(), platform: z.enum(['web', 'mobile']),
  status: z.enum(['draft', 'deleting']), publicPreviewEnabled: z.boolean(), createdAt: timestamp,
  source: projectSourceSchema.optional(),
})
/** The server may add modes before this client learns them; an unknown mode must not make a session unreadable. */
export const sessionModeSchema = z.string().min(1).max(32)
export const sessionSchema = z.object({
  id, projectId: id, status: z.enum(['QUEUED', 'RUNNING', 'IDLE', 'STOPPED', 'FAILED']), model: z.string(),
  effort: z.enum(['low', 'standard', 'high', 'xhigh']), mode: sessionModeSchema,
  sandboxId: z.string().optional(), error: z.string().optional(), messageCount: z.number().int().nonnegative(),
  heartbeatAt: timestamp.optional(), createdAt: timestamp,
  cancelRequested: z.boolean().optional(),
  /** Which run of this session the state describes; absent until the server starts numbering runs. */
  execution: z.number().int().positive().optional(),
  /** The run the user opened only to use the desktop; no agent turn runs in it. */
  desktopOnly: z.number().int().positive().optional(),
  cancelRequestedAt: timestamp.optional(),
  fallback: z.object({ status: z.enum(['AWAITING_CREDITS', 'AWAITING_CONSENT', 'QUEUED', 'RUNNING', 'CAPACITY_WAIT', 'EXHAUSTED', 'SHARED_LIMIT', 'UNAVAILABLE', 'COMPLETED']),
    reason: z.string(), resumable: z.boolean(), checkpointId: id.optional(), lane: z.enum(['premium', 'fallback']).optional(), consent: z.boolean(),
    imageExpiresAt: timestamp.optional(), resetAt: timestamp.optional(), retryAt: timestamp.optional(), limitLabel: z.string().optional(),
    offer: z.object({ accounting: z.literal('shared').optional(), provider: z.enum(['anthropic', 'nvidia']).optional(), model: z.string(), effort: z.enum(['low', 'standard', 'high', 'xhigh']), estimatedInput: z.boolean().optional() }).optional(),
  }).optional(),
  pendingInput: z.object({ id, kind: z.enum(['question', 'approval']), prompt: z.string(),
    questions: z.array(z.object({ id: z.string(), prompt: z.string().min(1).max(1000), options: z.array(z.object({
      label: z.string().min(1).max(120), description: z.string().max(300).optional(),
    })).min(2).max(4).optional() })).min(1).max(4).optional(),
  }).optional(),
  /** Autonomous pull-request checks and deployment monitoring, when this task has been published. */
  delivery: deliverySchema.optional(),
  /** The structured plan the agent proposed; absent until it proposes one. */
  plan: sessionPlanSchema.optional(),
})
export const messageSchema = z.object({
  seq: z.number().int().nonnegative(), role: z.enum(['user', 'assistant']), content: z.string(), createdAt: timestamp,
  attachments: z.array(attachmentRefSchema).default([]),
  voiceSpeaker: z.enum(['user', 'assistant']).optional(),
})
const capabilitySchema = z.discriminatedUnion('kind', [
  z.object({ key: z.string(), kind: z.literal('boolean'), value: z.boolean() }),
  z.object({ key: z.string(), kind: z.literal('number'), value: z.union([z.number(), z.literal('unlimited')]) }),
  z.object({ key: z.string(), kind: z.literal('string'), value: z.string() }),
  z.object({ key: z.string(), kind: z.literal('stringList'), value: z.array(z.string()) }),
])
export const accountSchema = z.object({
  uid: z.string().min(1), email: z.string(), emailVerified: z.boolean(), displayName: z.string().optional(),
  photoUrl: z.string().optional(), projectCount: z.number().int().nonnegative(),
  plan: z.object({ key: z.string(), name: z.string() }), subscriptionStatus: z.string().optional(),
  sessionModes: z.array(z.string().min(1).max(32)).default([...computerSessionModes]),
  defaultSessionMode: z.string().min(1).max(32).default('auto'),
  capabilities: z.array(capabilitySchema), limits: z.array(z.object({
    meterKey: z.string(), includedAllowance: z.number(), hardLimit: z.number(), overageEnabled: z.boolean(),
  })),
  models: z.array(z.object({ id: z.string(), name: z.string().min(1), efforts: z.array(z.enum(['low', 'standard', 'high', 'xhigh'])), maxOutputTokens: z.number().int().positive() })),
})
// Builds are unlimited by count; the server says so explicitly rather than sending a zero.
const allowanceQuantity = z.union([z.number(), z.literal('unlimited')])
export const usageSchema = z.object({ uid: z.string(), plan: z.object({ key: z.string(), name: z.string() }),
  meters: z.array(z.object({ meterKey: z.string(), unit: z.string(), label: z.string(),
    role: z.string().min(1).optional(),
    kind: z.enum(['COUNTER', 'GAUGE']), resetPeriod: z.enum(['NEVER', 'DAILY', 'WEEKLY', 'MONTHLY']),
    consumed: z.number().nonnegative(), reserved: z.number().nonnegative(), totalUsed: z.number().nonnegative(),
    prepaidConsumed: z.number().nonnegative().optional(), prepaidReserved: z.number().nonnegative().optional(),
    includedAllowance: allowanceQuantity, hardLimit: allowanceQuantity, overageEnabled: z.boolean(), periodStart: timestamp,
  }).refine(meter => (meter.prepaidConsumed ?? 0) <= meter.consumed && (meter.prepaidReserved ?? 0) <= meter.reserved
    && (meter.prepaidConsumed ?? 0) + (meter.prepaidReserved ?? 0) <= meter.totalUsed, 'Paid usage cannot exceed reported totals.')),
})
export const sessionUsageSchema = z.object({ sessionId: id,
  meters: z.array(z.object({ meterKey: z.string(), unit: z.string(), label: z.string(), settled: z.number().nonnegative(), open: z.number().nonnegative() })),
})
export type BackendSessionUsage = z.infer<typeof sessionUsageSchema>

/** The customer's view of support access: the pending code's expiry (never the code), the active grant, and what support did. */
export const supportAccessSchema = z.object({
  code: z.object({ expiresAt: timestamp }).nullable(),
  grant: z.object({ id: z.string(), grantedAt: timestamp, expiresAt: timestamp }).nullable(),
  events: z.array(z.object({ id: z.string(), kind: z.string().min(1), at: timestamp, by: z.enum(['customer', 'support']), sessionId: z.string().optional() })),
})
export type BackendSupportAccess = z.infer<typeof supportAccessSchema>

export const billingSubscriptionSchema = z.object({ subscription: z.object({
  planKey: z.string().min(1), planName: z.string().min(1), status: z.string().min(1),
  stripeStatus: z.enum(['incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused']),
  currentPeriodStart: timestamp, currentPeriodEnd: timestamp,
  cancelAtPeriodEnd: z.boolean(), cancelAt: timestamp.nullable(), collectionPaused: z.boolean(),
  price: z.object({ amountMinor: z.number().int().nonnegative(), currency: z.string().regex(/^[a-z]{3}$/),
    interval: z.enum(['day', 'week', 'month', 'year']), intervalCount: z.number().int().positive(),
    taxBehavior: z.enum(['inclusive', 'exclusive', 'unspecified']),
    quantity: z.number().int().positive(), recurringSubtotalMinor: z.number().int().nonnegative(),
  }), discountsApplied: z.boolean(),
}).nullable() })
export type BackendSubscription = NonNullable<z.infer<typeof billingSubscriptionSchema>['subscription']>


const queuedSchema = z.object({ id, sessionId: id, prompt: z.string(), attachments: z.array(attachmentRefSchema).default([]), createdAt: timestamp })
const acceptedMessageSchema = z.union([
  z.object({ steered: z.literal(true), sessionId: id }),
  z.object({ queued: z.literal(true), queuedMessage: queuedSchema }),
  z.object({ queued: z.literal(false), session: sessionSchema }),
])
const emailVerificationCodeSentSchema = z.object({
  verified: z.boolean(),
  expiresInSeconds: z.number().int().nonnegative(),
  resendAfterSeconds: z.number().int().nonnegative(),
})
const emailVerificationResultSchema = z.object({ verified: z.boolean() })
const desktopCloseSchema = z.object({ sessionId: id, execution: z.number().int().positive(), closing: z.literal(true) }).strict()
const desktopRequestSchema = z.object({ sessionId: id, execution: z.number().int().positive(), requested: z.literal(true) }).strict()
const desktopTicketSchema = z.object({
  ticket: z.string().min(1).max(2048),
  expiresInSeconds: z.number().positive(),
  path: z.string(),
})
export type BackendProject = z.infer<typeof projectSchema>
export type BackendSession = z.infer<typeof sessionSchema>
export type BackendAccount = z.infer<typeof accountSchema>
export type BackendUsage = z.infer<typeof usageSchema>
export type BackendMessage = z.infer<typeof messageSchema>
export type SessionEvent = { id?: string; type: string; data: Record<string, unknown> }
const planSchema = z.object({ key: z.string(), name: z.string(), rank: z.number(),
  price: z.object({ amountMinor: z.number().int().positive(), currency: z.string().regex(/^[a-z]{3}$/), interval: z.enum(['day', 'week', 'month', 'year']) }).optional(),
  automaticFallback: z.boolean().optional(),
  capabilities: z.array(capabilitySchema.and(z.object({ label: z.string() }))),
  allowances: z.array(z.object({
    key: z.string(), label: z.string(), unit: z.string(),
    role: z.string().optional(),
    resetPeriod: z.enum(['NEVER', 'DAILY', 'WEEKLY', 'MONTHLY']).optional(),
    included: allowanceQuantity, limit: allowanceQuantity,
  })),
})
export type BackendPlan = z.infer<typeof planSchema>

export class BackendError extends Error {
  readonly status: number
  readonly code: string
  readonly requestId?: string
  readonly details?: unknown
  constructor(status: number, code: string, message: string, requestId?: string, details?: unknown) {
    super(message); this.name = 'BackendError'; this.status = status; this.code = code
    this.requestId = requestId
    this.details = details
  }
}

/** Explicit configuration; never silently send account tokens to a guessed server. */
export function backendOrigin(value: string): string {
  const url = new URL(value)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) throw new Error('Backend URL must be an HTTPS origin (HTTP is allowed only on loopback).')
  return url.origin
}

const keySchema = z.string().regex(/^[A-Za-z0-9_-]{16,128}$/)
const streamId = z.string().regex(/^\d{1,20}-\d{1,20}$/)
const socketEvent = z.object({ id: streamId.optional(), type: z.string().min(1), data: z.record(z.string(), z.unknown()) })
const errorSchema = z.object({ error: z.object({ code: z.string(), message: z.string(), details: z.unknown().optional() }), requestId: z.string().optional() })

/** Uncertain mutations are never retried; only a rejected expired token is refreshed once. */
export class BackendClient {
  private readonly origin: string
  private readonly token: (forceRefresh?: boolean) => Promise<string>
  private readonly fetcher: typeof fetch
  constructor(options: { origin: string; token: (forceRefresh?: boolean) => Promise<string>; fetch?: typeof fetch }) {
    this.origin = backendOrigin(options.origin); this.token = options.token
    const fetcher = options.fetch ?? fetch
    // Native browser fetch must not receive this BackendClient as its receiver.
    this.fetcher = (...args) => fetcher(...args)
  }

  private async response(path: string, options: { method?: string; body?: unknown; raw?: { body: Blob; contentType: string }; key?: string; signal?: AbortSignal; public?: true } = {}, forceRefresh = false, rateLimited = false): Promise<Response> {
    const token = options.public ? undefined : await this.token(forceRefresh)
    options.signal?.throwIfAborted()
    if (!options.public && !token) throw new BackendError(401, 'auth/missing-token', 'Sign in to continue.')
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}
    if (options.body !== undefined && options.raw !== undefined) throw new Error('A request carries either JSON or a raw body, not both.')
    if (options.body !== undefined) headers['Content-Type'] = 'application/json'
    if (options.raw !== undefined) headers['Content-Type'] = options.raw.contentType
    if (options.key !== undefined) headers['Idempotency-Key'] = keySchema.parse(options.key)
    const response = await this.fetcher(`${this.origin}${path}`, {
      method: options.method ?? 'GET', headers, cache: 'no-store', credentials: 'omit', redirect: 'error',
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
      ...(options.raw === undefined ? {} : { body: options.raw.body }),
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    })
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null)
      const error = errorSchema.safeParse(body)
      if (!options.public && !forceRefresh && error.success && (
        response.status === 401 && error.data.error.code === 'auth/token-expired' ||
        response.status === 403 && error.data.error.code === 'auth/email-not-verified'
      )) {
        return this.response(path, options, true, rateLimited)
      }
      // The server rate limiter rejects before doing work, so one retry after
      // its own window is safe for reads and writes alike.
      if (!rateLimited && error.success && error.data.error.code === 'rate-limit/exceeded') {
        const seconds = Number((error.data.error.details as { retryAfterSeconds?: unknown } | undefined)?.retryAfterSeconds)
        if (Number.isFinite(seconds) && seconds > 0 && seconds <= 60) {
          await new Promise((resolve) => setTimeout(resolve, seconds * 1000))
          options.signal?.throwIfAborted()
          return this.response(path, options, forceRefresh, true)
        }
      }
      throw error.success
        ? new BackendError(response.status, error.data.error.code, error.data.error.message, error.data.requestId, error.data.error.details)
        : new BackendError(response.status, 'response/invalid-error', 'The server returned an invalid error response.')
    }
    return response
  }

  requireLiveSession(sessionId: string): this {
    if (!this.liveCommands.has(sessionId)) throw new BackendError(503, 'session/reconnecting', 'The session is reconnecting. Try again when it is connected.')
    return this
  }

  private readonly liveCommands = new Map<string, (type: string, key: string, body: unknown) => Promise<Response>>()

  private async json<T>(schema: z.ZodType<T>, path: string, options?: Parameters<BackendClient['response']>[1]): Promise<T> {
    const match = /^\/sessions\/([A-Za-z0-9_-]+)\/(messages|cancel|continuation|plan\/approve|plan)$/.exec(path)
    const send = match && options?.key && this.liveCommands.get(match[1])
    let response: Response
    if (send && match && options?.key) {
      const commands: Record<string, string> = { messages: 'message', cancel: 'stop', continuation: 'continue', 'plan/approve': 'approve', plan: 'plan' }
      response = await send(commands[match[2]], options.key, options.body)
      if (!response.ok) {
        const problem = errorSchema.parse(await response.json())
        throw new BackendError(response.status, problem.error.code, problem.error.message, problem.requestId, problem.error.details)
      }
    } else {
      response = await this.response(path, options)
    }
    let body: unknown
    try { body = await response.json() }
    catch { throw new BackendError(502, 'response/invalid-json', 'The server returned invalid JSON.') }
    const result = schema.safeParse(body)
    if (!result.success) throw new BackendError(502, 'response/invalid', 'The server returned an unexpected response.')
    return result.data
  }

  socketUrl(path: string) {
    const url = new URL(path, this.origin)
    if (url.origin !== this.origin) throw new Error('Invalid socket origin.')
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    return url.href
  }

  me(signal?: AbortSignal) { return this.json(accountSchema, '/me', { signal }) }
  voice(signal?: AbortSignal) {
    return this.json(z.object({ available: z.boolean(), privacyNotice: z.string(), privacyVersion: z.string().nullable(), maxCallSeconds: z.number().int().positive().nullable() }), '/voice', { signal })
  }
  async voiceSocket(sessionId: string, consentVersion: string): Promise<WebSocket> {
    const path = `/sessions/${id.parse(sessionId)}`
    const access = await this.voiceAccess(sessionId)
    if (access.privacyVersion !== consentVersion) throw new Error('Voice privacy information changed. Review it before starting again.')
    const token = await this.token(true)
    if (!token) throw new Error('Sign in to use voice.')
    const url = new URL(`${this.origin}${path}/voice`)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    const socket = new WebSocket(url)
    // Authentication in the first frame keeps bearer tokens out of URLs and access logs.
    socket.addEventListener('open', () => socket.send(JSON.stringify({ type: 'authenticate', token, consentVersion })), { once: true })
    return socket
  }
  voiceAccess(sessionId: string) { return this.json(z.object({ privacyVersion: z.string().min(1), maxCallSeconds: z.number().int().positive() }), `/sessions/${id.parse(sessionId)}/voice-access`) }
  sendEmailVerificationCode() {
    return this.json(emailVerificationCodeSentSchema, '/auth/email-verification/code', { method: 'POST' })
  }
  verifyEmailCode(code: string) {
    const body = z.object({ code: z.string().regex(/^[0-9]{6}$/) }).strict().parse({ code })
    return this.json(emailVerificationResultSchema, '/auth/email-verification/verify', { method: 'POST', body })
  }
  usage(signal?: AbortSignal) { return this.json(usageSchema, '/me/usage', { signal }) }
  sessionUsage(sessionId: string, signal?: AbortSignal) { return this.json(sessionUsageSchema, `/sessions/${id.parse(sessionId)}/usage`, { signal }) }
  plans(signal?: AbortSignal) { return this.json(z.object({ plans: z.array(planSchema) }), '/plans', { signal, public: true }) }
  billingSubscription(signal?: AbortSignal) { return this.json(billingSubscriptionSchema, '/billing/subscription', { signal }) }
  billingCredits(signal?: AbortSignal) { return this.json(billingCreditsSchema, '/billing/credits', { signal }) }
  creditCheckout(input: { offerId: string; offerVersion: string; customAmountMinor?: number; continuation?: CreditTask }, key: string) {
    const body = z.object({ offerId: creditOfferSchema.shape.id, offerVersion: creditOfferSchema.shape.version, customAmountMinor:creditOfferSchema.shape.customAmountMinor, continuation: creditTaskSchema.optional() }).strict().parse(input)
    return this.json(creditCheckoutSchema, '/billing/credits/checkout', { method: 'POST', body, key })
  }
  creditPurchase(purchaseId: string, signal?: AbortSignal) {
    return this.json(creditPurchaseSchema, `/billing/credits/purchases/${encodeURIComponent(creditPurchaseSchema.shape.purchaseId.parse(purchaseId))}`, { signal })
  }
  billingPortal() { return this.json(z.object({ url: z.url().startsWith('https://') }), '/billing/portal', { method: 'POST' }) }
  checkout(planKey: string) { return this.json(z.object({ url: z.url().startsWith('https://') }), '/billing/checkout', {
    method: 'POST', body: { planKey: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/).parse(planKey) },
  }) }
  supportAccess(signal?: AbortSignal) { return this.json(supportAccessSchema, '/me/support-access', { signal }) }
  issueSupportCode() { return this.json(z.object({ code: z.string().regex(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/), expiresAt: timestamp }), '/me/support-access/code', { method: 'POST' }) }
  async cancelSupportCode() { await this.response('/me/support-access/code', { method: 'DELETE' }) }
  async endSupportAccess() { await this.response('/me/support-access', { method: 'DELETE' }) }
  requestErasure() { return this.json(z.object({ request: z.object({ reference: z.string(), kind: z.literal('erasure'), status: z.enum(['RECEIVED', 'IN_PROGRESS', 'COMPLETED']), receivedAt: timestamp }), message: z.string() }),
    '/me/privacy-requests', { method: 'POST', body: { kind: 'erasure' } }) }
  connectionCatalogue(signal?: AbortSignal) { return this.json(catalogueSchema, '/connections/catalogue', { signal }) }
  connections(signal?: AbortSignal) { return this.json(connectionListSchema, '/connections', { signal }) }
  connectPlugin(input: { connector: string; name: string; url: string; token?: string; projectIds: string[] }) {
    return this.json(pluginCreatedSchema, '/connections/mcp', { method: 'POST', body: input })
  }
  pluginTools(connectionId: string, signal?: AbortSignal) { return this.json(pluginToolsSchema, `/connections/${encodeURIComponent(connectionId)}/tools`, { signal }) }
  refreshPluginTools(connectionId: string) { return this.json(pluginToolsSchema, `/connections/${encodeURIComponent(connectionId)}/tools/refresh`, { method: 'POST' }) }
  setPluginPermissions(connectionId: string, tools: readonly Pick<PluginTool, 'name' | 'fingerprint' | 'mode'>[]) {
    return this.json(pluginToolsSchema, `/connections/${encodeURIComponent(connectionId)}/tools`, { method: 'PUT', body: { permissions: tools.every(tool => tool.mode === 'off') ? [] : tools.map(({ name, fingerprint, mode }) => ({ name, fingerprint, mode })) } })
  }
  connection(id: string, signal?: AbortSignal) { return this.json(connectionDetailSchema, `/connections/${encodeURIComponent(id)}`, { signal }) }
  setConnectionGrants(id: string, projectIds: readonly string[]) {
    return this.json(connectionDetailSchema, `/connections/${encodeURIComponent(id)}/grants`, { method: 'PUT', body: { projectIds } })
  }
  disconnectConnection(id: string) { return this.json(disconnectSchema, `/connections/${encodeURIComponent(id)}`, { method: 'DELETE' }) }
  startConnection(connector: ConnectorKey, input?: { returnTo: string; projectIds?: readonly string[] }) {
    return this.json(connectionStartSchema, `/connections/${encodeURIComponent(connector)}/start`, { method: 'POST', ...(input ? { body: input } : {}) })
  }
  completeGitHubConnection(input: { state: string; code: string; installationId: number; returnTo: string }) {
    return this.json(connectionDetailSchema, '/connections/github/complete', { method: 'POST', body: input })
  }

  completeNetlifyConnection(input: { state: string; code: string; returnTo: string }) {
    return this.json(connectionDetailSchema, '/connections/netlify/complete', { method: 'POST', body: input })
  }
  netlifyDeployments(projectId: string, signal?: AbortSignal) {
    return this.json(netlifyDeploymentsSchema.refine(value => value.deployments.every(record => record.projectId === projectId)), `/projects/${id.parse(projectId)}/netlify-deployments`, { signal })
  }
  approveNetlifyDeployment(projectId: string, deploymentId: string, sha256: string) {
    return this.json(netlifyDeploymentFor(projectId, deploymentId), `/projects/${id.parse(projectId)}/netlify-deployments/${id.parse(deploymentId)}/approve`, { method: 'POST', body: { sha256: z.string().regex(/^[a-f0-9]{64}$/).parse(sha256) } })
  }
  refreshNetlifyDeployment(projectId: string, deploymentId: string, signal?: AbortSignal) {
    return this.json(netlifyDeploymentFor(projectId, deploymentId), `/projects/${id.parse(projectId)}/netlify-deployments/${id.parse(deploymentId)}/refresh`, { method: 'POST', signal })
  }
  rejectNetlifyDeployment(projectId: string, deploymentId: string) {
    return this.json(netlifyDeploymentFor(projectId, deploymentId), `/projects/${id.parse(projectId)}/netlify-deployments/${id.parse(deploymentId)}/reject`, { method: 'POST' })
  }
  connectionRepositories(connectionId: string, signal?: AbortSignal) {
    return this.json(repositoryListSchema, `/connections/${encodeURIComponent(connectionId)}/repositories`, { signal })
  }
  bindProjectSource(projectId: string, input: { connectionId: string; fullName: string }) {
    return this.json(projectSourceResponseSchema, `/projects/${id.parse(projectId)}/source`, { method: 'PUT', body: input })
  }
  unbindProjectSource(projectId: string) {
    return this.json(projectSourceResponseSchema, `/projects/${id.parse(projectId)}/source`, { method: 'DELETE' })
  }
  projects(signal?: AbortSignal) { return this.json(z.object({ projects: z.array(projectSchema) }), '/projects?limit=100', { signal }) }
  project(projectId: string, signal?: AbortSignal) { return this.json(projectSchema, `/projects/${id.parse(projectId)}`, { signal }) }
  files(projectId: string, signal?: AbortSignal, ref?: string) {
    const query = ref === undefined ? '' : `?${new URLSearchParams({ ref: fileRef.parse(ref) })}`
    return this.json(fileTreeSchema, `/projects/${id.parse(projectId)}/files${query}`, { signal })
  }
  file(projectId: string, path: string, signal?: AbortSignal, ref?: string) {
    const query = new URLSearchParams({ path: z.string().min(1).max(1024).parse(path) })
    if (ref !== undefined) query.set('ref', fileRef.parse(ref))
    return this.json(fileSchema, `/projects/${id.parse(projectId)}/files/content?${query}`, { signal })
  }
  history(projectId: string, signal?: AbortSignal) { return this.json(historySchema, `/projects/${id.parse(projectId)}/changes`, { signal }) }
  changes(projectId: string, commit: string, signal?: AbortSignal) { return this.json(changesSchema, `/projects/${id.parse(projectId)}/changes/${sha.parse(commit)}`, { signal }) }
  async archive(projectId: string) {
    const response = await this.response(`/projects/${id.parse(projectId)}/archive`)
    if (!response.headers.get('content-type')?.startsWith('application/zip')) throw new BackendError(502, 'response/invalid', 'The server did not return a project archive.')
    return response.blob()
  }
  renameProject(projectId: string, name: string) {
    const body = z.object({ name: z.string().trim().min(1).max(100).regex(/^[^\u0000-\u001f\u007f]+$/) }).parse({ name })
    return this.json(projectSchema, `/projects/${id.parse(projectId)}`, { method: 'PATCH', body })
  }
  createProject(input: { name: string; description?: string }, key: string) {
    const body = z.object({ name: z.string().trim().min(1).max(100).regex(/^[^\u0000-\u001f\u007f]+$/),
      description: z.string().trim().max(500).regex(/^[^\u0000-\u001f\u007f]+$/).optional() }).strict().parse(input)
    return this.json(projectSchema, '/projects', { method: 'POST', body, key: keySchema.parse(key) })
  }
  async deleteProject(projectId: string) { await this.response(`/projects/${id.parse(projectId)}`, { method: 'DELETE' }) }
  sessions(projectId: string, signal?: AbortSignal) { return this.json(z.object({ sessions: z.array(sessionSchema) }), `/projects/${id.parse(projectId)}/sessions?limit=100`, { signal }) }
  createSession(projectId: string, input: { prompt: string; model: string; mode?: ComputerSessionMode; effort?: 'low' | 'standard' | 'high' | 'xhigh'; attachments?: AttachmentRef[] }, key: string) {
    const body = z.object({ prompt: promptSchema, model: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/),
      mode: computerSessionModeSchema.optional(), effort: z.enum(['low', 'standard', 'high', 'xhigh']).optional(), attachments: attachmentRefsSchema.optional() }).strict().parse(input)
    return this.json(sessionSchema, `/projects/${id.parse(projectId)}/sessions`, { method: 'POST', body, key: keySchema.parse(key) })
  }
  createVoiceSession(projectId: string, model: string, key: string) {
    const body = z.object({ entrypoint: z.literal('voice'), model: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/), mode: z.literal('plan') }).strict().parse({ entrypoint: 'voice', model, mode: 'plan' })
    return this.json(sessionSchema, `/projects/${id.parse(projectId)}/sessions`, { method: 'POST', body, key: keySchema.parse(key) })
  }
  session(sessionId: string, signal?: AbortSignal) { return this.json(sessionSchema, `/sessions/${id.parse(sessionId)}`, { signal }) }
  async desktopTicket(sessionId: string) {
    const encodedId = encodeURIComponent(id.parse(sessionId))
    const ticket = await this.json(desktopTicketSchema, `/sessions/${encodedId}/desktop-ticket`, { method: 'POST' })
    if (ticket.path !== `/sessions/${encodedId}/desktop`) {
      throw new BackendError(502, 'response/invalid', 'The server returned an invalid desktop ticket.')
    }
    return ticket
  }
  /** Asks for the desktop: during a build it joins the run, otherwise the server opens the project's machine for the user. Refused when `execution` is stale. */
  requestDesktop(sessionId: string, execution: number) {
    const encodedId = encodeURIComponent(id.parse(sessionId))
    const body = z.object({ execution: z.number().int().positive() }).strict().parse({ execution })
    return this.json(desktopRequestSchema, `/sessions/${encodedId}/desktop`, { method: 'POST', body })
  }
  /** Closes a desktop the user opened with no build running; the server saves the project before the machine stops. */
  closeDesktop(sessionId: string, execution: number) {
    const encodedId = encodeURIComponent(id.parse(sessionId))
    const body = z.object({ execution: z.number().int().positive() }).strict().parse({ execution })
    return this.json(desktopCloseSchema, `/sessions/${encodedId}/desktop`, { method: 'DELETE', body })
  }
  messages(sessionId: string, signal?: AbortSignal) { return this.json(z.object({ messages: z.array(messageSchema) }), `/sessions/${id.parse(sessionId)}/messages?limit=200`, { signal }) }
  queuedMessages(sessionId: string, signal?: AbortSignal) { return this.json(z.object({ queuedMessages: z.array(queuedSchema), nextCursor: z.string().nullable() }), `/sessions/${id.parse(sessionId)}/queued-messages?limit=100`, { signal }) }
  sendMessage(sessionId: string, input: { prompt: string; steer?: boolean; mode?: ComputerSessionMode; attachments?: AttachmentRef[]; inputResponse?: { id: string; answer: string } }, key: string) {
    const body = z.object({ prompt: promptSchema, steer: z.boolean().optional(), mode: computerSessionModeSchema.optional(), attachments: attachmentRefsSchema.optional(),
      inputResponse: z.object({ id, answer: promptSchema }).strict().optional() }).strict().parse(input)
    return this.json(acceptedMessageSchema, `/sessions/${id.parse(sessionId)}/messages`, { method: 'POST', body, key: keySchema.parse(key) })
  }
  /** Uploads one image as a raw body; the server answers with the reference a message can carry. */
  uploadAttachment(file: Blob, signal?: AbortSignal) {
    if (!isAttachmentMediaType(file.type)) throw new BackendError(415, 'attachment/unsupported-type', 'Attach a PNG, JPEG, WebP or GIF image.')
    return this.json(storedAttachmentSchema, '/attachments', { method: 'POST', raw: { body: file, contentType: file.type }, signal })
  }
  /** The caller's own upload, as bytes; the server refuses anyone else's. */
  async attachmentBlob(attachmentId: string, signal?: AbortSignal) {
    const response = await this.response(`/attachments/${z.string().uuid().parse(attachmentId)}`, { signal })
    const type = response.headers.get('content-type')?.split(';')[0]?.trim() ?? ''
    if (!isAttachmentMediaType(type)) throw new BackendError(502, 'response/invalid', 'The server returned an unexpected attachment type.')
    return response.blob()
  }
  continueSession(sessionId: string, input: { checkpointId: string; lane: 'premium' | 'fallback'; model: string; effort: 'low' | 'standard' | 'high' | 'xhigh' }, key: string) {
    const body = z.object({ checkpointId: id, lane: z.enum(['premium', 'fallback']), model: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/), effort: z.enum(['low', 'standard', 'high', 'xhigh']) }).strict().parse(input)
    return this.json(sessionSchema, `/sessions/${id.parse(sessionId)}/continuation`, { method: 'POST', body, key: keySchema.parse(key) })
  }

  /** Approves the plan revision the user read; the server refuses any other revision and starts the build itself. */
  approvePlan(sessionId: string, revision: number, key: string) {
    const body = z.object({ revision: z.number().int().positive() }).strict().parse({ revision })
    return this.json(sessionSchema, `/sessions/${id.parse(sessionId)}/plan/approve`, { method: 'POST', body, key: keySchema.parse(key) })
  }
  /** A user edit becomes a new revision and withdraws any approval; `revision` must be the one the user edited. */
  editPlan(sessionId: string, revision: number, update: PlanUpdate, key: string) {
    const body = { revision: z.number().int().positive().parse(revision), ...planUpdateSchema.parse(update) }
    return this.json(z.object({ plan: sessionPlanSchema }), `/sessions/${id.parse(sessionId)}/plan`, { method: 'PATCH', body, key: keySchema.parse(key) })
  }

  /** Stops one specific run: the server refuses a Stop whose `execution` is no longer the current one. */
  cancel(sessionId: string, key: string, execution?: number) {
    const body = execution === undefined ? undefined : z.object({ execution: z.number().int().positive() }).strict().parse({ execution })
    return this.json(sessionSchema, `/sessions/${id.parse(sessionId)}/cancel`, { method: 'POST', key: keySchema.parse(key), ...(body === undefined ? {} : { body }) })
  }

  /** One connection. Caller owns reconnect UI/backoff; control frames never advance the resume cursor. */
  async events(sessionId: string, options: { signal: AbortSignal; after?: string; onOpen?: () => void; onEvent: (event: SessionEvent) => void | Promise<void> }) {
    const token = await this.token()
    options.signal.throwIfAborted()
    const after = streamId.optional().parse(options.after)
    const socket = new WebSocket(this.socketUrl(`/sessions/${id.parse(sessionId)}/live`))
    const pending = new Map<string, { resolve: (response: Response) => void; reject: (error: Error) => void }>()
    const command = (type: string, key: string, body: unknown) => new Promise<Response>((resolve, reject) => {
      if (pending.has(key)) return reject(new Error('This request is already in progress.'))
      socket.send(JSON.stringify({ type, key, body }))
      pending.set(key, { resolve, reject })
    })
    const abort = () => socket.close()
    options.signal.addEventListener('abort', abort, { once: true })
    let queue = Promise.resolve()
    let queuedBytes = 0
    let ended = false
    try {
      await new Promise<void>((resolve, reject) => {
        socket.onopen = () => socket.send(JSON.stringify({ type: 'open', token, after }))
        socket.onerror = () => reject(new Error('Session connection interrupted.'))
        socket.onmessage = ({ data }) => {
          try {
            if (typeof data !== 'string' || data.length > 1048576) throw new Error('Invalid session frame.')
            const frame = JSON.parse(data)
            if (frame.type === 'ready') {
              this.liveCommands.set(sessionId, command)
              options.onOpen?.()
              return
            }
            if (frame.type === 'rejected') {
              const problem = errorSchema.parse(frame.body)
              throw new BackendError(frame.status, problem.error.code, problem.error.message)
            }
            if (frame.type === 'reply') {
              const request = pending.get(frame.key)
              if (!request) throw new Error('Unexpected session acknowledgement.')
              pending.delete(frame.key)
              request.resolve(Response.json(frame.body, { status: frame.status }))
              return
            }
            const event = socketEvent.parse(frame)
            queuedBytes += data.length
            if (queuedBytes > 1048576) throw new Error('Session updates exceeded the buffer limit.')
            queue = queue.then(async () => {
              if (!ended && !options.signal.aborted) await options.onEvent(event)
              queuedBytes -= data.length
            })
            void queue.catch(reject)
          } catch (error) { reject(error) }
        }
        socket.onclose = (event) => {
          if (this.liveCommands.get(sessionId) === command) this.liveCommands.delete(sessionId)
          for (const request of pending.values()) request.reject(new Error('Connection closed before the request was acknowledged.'))
          pending.clear()
          void queue.then(async () => {
            if (!options.signal.aborted && event.code === 4401) {
              await options.onEvent({ type: 'stream.closing', data: { reason: event.reason } })
            }
          }).then(resolve, reject)
        }
      })
    } finally {
      ended = true
      options.signal.removeEventListener('abort', abort)
      if (this.liveCommands.get(sessionId) === command) this.liveCommands.delete(sessionId)
      for (const request of pending.values()) request.reject(new Error('Connection closed before the request was acknowledged.'))
      socket.close()
    }
  }
}

// Keep in sync with the server's prompt contract; server validation remains authoritative.
const promptSchema = z.string().trim().min(1).max(8000).regex(/^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+$/)
