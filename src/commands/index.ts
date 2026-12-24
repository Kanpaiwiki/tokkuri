import { scheduleCommand } from './schedule.ts'
import { searchCommands } from './search.ts'
import { listCommand, profileCommand } from './users.ts'
import type { Command } from './types.ts'

export const commands = new Map<string, Command>(
  [...searchCommands, scheduleCommand, profileCommand, listCommand].map(command => [command.data.name, command]),
)
