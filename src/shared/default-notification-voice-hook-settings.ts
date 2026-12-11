import type { RepoHookSettings } from './workspace-setup/orca-yaml-hook-types'
import type { VoiceSettings } from './speech/speech-types'
import { DICTATION_LANGUAGE_AUTO } from './speech/models/dictation-language'
import { DEFAULT_UNLOAD_MODEL_AFTER_MINUTES } from './speech/models/voice-model-unload'
import { DEFAULT_SETUP_AGENT_STARTUP_POLICY } from './agent-launch/startup/setup-agent-startup-policy'

export { getDefaultNotificationSettings } from './notifications/notification-settings-defaults'

export function getDefaultVoiceSettings(): VoiceSettings {
  return {
    enabled: false,
    sttModel: '',
    modelsDir: '',
    dictationLanguage: DICTATION_LANGUAGE_AUTO,
    dictationMode: 'toggle' as const,
    dictationHoldToRecord: true,
    removeFillerWords: true,
    terminalConfirmBeforeInsert: false,
    openAiApiKeyConfigured: false,
    microphoneDeviceId: null,
    microphoneDeviceLabel: null,
    unloadModelAfterMinutes: DEFAULT_UNLOAD_MODEL_AFTER_MINUTES
  }
}

export function getDefaultRepoHookSettings(): RepoHookSettings {
  return {
    mode: 'auto',
    setupRunPolicy: 'run-by-default',
    setupAgentStartupPolicy: DEFAULT_SETUP_AGENT_STARTUP_POLICY,
    scripts: {
      setup: '',
      archive: ''
    }
  }
}
