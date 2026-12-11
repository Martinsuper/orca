import { formatAgentTypeLabel } from '../../../shared/agent-status/presentation/agent-type-label'
import { sliceAtCodeUnitLimit } from '../../../shared/text/surrogate-safe-text-slice'

const NOTIFICATION_AGENT_LABEL_MAX_LENGTH = 40

export function formatNotificationAgentLabel(agentType: string | null | undefined): string {
  return formatAgentTypeLabel(
    normalizeNotificationText(agentType, NOTIFICATION_AGENT_LABEL_MAX_LENGTH)
  )
}

export function normalizeNotificationText(
  value: string | null | undefined,
  maxLength: number
): string {
  const normalized = value?.replace(/\s+/g, ' ').trim() ?? ''
  return normalized.length <= maxLength
    ? normalized
    : `${sliceAtCodeUnitLimit(normalized, maxLength - 1)}…`
}
