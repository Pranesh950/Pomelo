export type AgentData = {
  id: string
  role: string
  name: string
  approved: boolean
  paused: boolean
  sprite: number | null
}

export type MessageData = {
  id: string
  agentId: string
  conversationId?: string | null
  author: 'agent' | 'you'
  body: string
}

export type ConversationData = {
  id: string
  agentId: string
  title: string
  createdAt: string
  updatedAt: string
}

export type MediaData = {
  id: string
  name: string
  mime: string
  size: number
  seconds: number | null
  width: number | null
  height: number | null
  createdAt: string
}

export type DocData = {
  id: string
  agentId: string | null
  title: string
  kind: string
  body: string
  createdAt: string
}

export type { OfficeProfileData } from './profile'
import type { OfficeProfileData } from './profile'

export type OfficeToolsData = {
  search: boolean
  fetch: boolean
  browser: boolean
  searchProvider: string | null
}

export type OfficeData = {
  me: {
    email: string
    company: string
  }
  tools: OfficeToolsData
  profile: OfficeProfileData | null
  agents: AgentData[]
  messages: MessageData[]
  conversations: ConversationData[]
  media: MediaData[]
  documents: DocData[]
  decor: string[]
}
