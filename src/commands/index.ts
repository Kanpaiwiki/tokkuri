import { linkCommand, notificationsCommand, unlinkCommand } from './account.ts'
import { scheduleCommand } from './schedule.ts'
import { searchCommands } from './search.ts'
import { seasonCommands } from './season.ts'
import type { Command } from './types.ts'
import { listCommand, profileCommand } from './users.ts'
import { watchingCommand } from './watching.ts'

export const commands = new Map<string, Command>([
  ...searchCommands, scheduleCommand, ...seasonCommands, profileCommand, listCommand,
  linkCommand, unlinkCommand, watchingCommand, notificationsCommand,
].map(command => [command.data.name, command]))
