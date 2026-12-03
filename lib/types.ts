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
  author: 'agent' | 'you'
  body: string
}

export type ChannelData = {
  provider: string
  account: string
}

export type DocData = {
  id: string
  agentId: string | null
  title: string
  kind: string
  body: string
  createdAt: string
}

export type OfficeData = {
  me: {
    email: string
    company: string
  }
  agents: AgentData[]
  messages: MessageData[]
  channels: ChannelData[]
  documents: DocData[]
  decor: string[]
}
