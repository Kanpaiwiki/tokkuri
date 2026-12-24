import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, SlashCommandBuilder, TextInputBuilder, TextInputStyle,
} from 'discord.js'
import type { Command } from './types.ts'

const LINKED_HELP = 'Ya puedes usar `/viendo` para apuntar episodios y `/avisos` para recibir novedades por privado.'

export const linkCommand: Command = {
  personal: true,
  data: new SlashCommandBuilder()
    .setName('vincular')
    .setDescription('Conecta tu cuenta de KanpaiWiki con Discord')
    .toJSON(),

  async run(interaction, _api, { accounts }) {
    const link = accounts.find(interaction.user.id)
    if (link) return { content: `Ya tienes vinculada la cuenta **${link.username}**. Para cambiarla, usa antes \`/desvincular\`.` }

    return {
      content: [
        '**Vincula tu cuenta en dos pasos:**',
        '1. Abre KanpaiWiki, da permiso a Tokkuri y copia el código que te sale.',
        '2. Vuelve aquí y pulsa «Pegar el código». Caduca en 10 minutos.',
        '',
        'No le des ese código a nadie: con él podrían ver y cambiar tu lista.',
      ].join('\n'),
      components: [new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel('1. Abrir KanpaiWiki').setStyle(ButtonStyle.Link).setURL(accounts.start(interaction.user.id)),
        new ButtonBuilder().setLabel('2. Pegar el código').setStyle(ButtonStyle.Primary).setCustomId('vincular:modal'),
      )],
    }
  },

  modal: {
    build: () => new ModalBuilder().setCustomId('vincular:modal').setTitle('Vincular KanpaiWiki').addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder().setCustomId('codigo').setLabel('Código que te ha dado KanpaiWiki')
          .setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(4000),
      ),
    ),
    async submit(interaction, { accounts }) {
      const link = await accounts.finish(interaction.user.id, interaction.fields.getTextInputValue('codigo'))
      return { content: `Cuenta vinculada: **${link.username}**. ${LINKED_HELP}` }
    },
  },
}

export const unlinkCommand: Command = {
  personal: true,
  data: new SlashCommandBuilder()
    .setName('desvincular')
    .setDescription('Desconecta tu cuenta de KanpaiWiki y apaga los avisos')
    .toJSON(),
  async run(interaction, _api, { accounts }) {
    await accounts.unlink(interaction.user.id)
    return { content: 'Cuenta desvinculada. El bot ya no guarda nada tuyo ni tiene acceso a tu cuenta.' }
  },
}

export const notificationsCommand: Command = {
  personal: true,
  data: new SlashCommandBuilder()
    .setName('avisos')
    .setDescription('Novedades de lo que sigues en KanpaiWiki, por mensaje privado')
    .addStringOption(o => o.setName('estado').setDescription('Activar o desactivar').setRequired(true).addChoices(
      { name: 'Activar', value: 'on' },
      { name: 'Desactivar', value: 'off' },
    ))
    .toJSON(),
  async run(interaction, _api, { notifier }) {
    if (interaction.options.getString('estado', true) === 'off') {
      notifier.disable(interaction.user.id)
      return { content: 'Avisos desactivados.' }
    }
    await notifier.enable(interaction.user.id)
    return { content: 'Avisos activados. Te llegarán por privado los mismos avisos de episodios, estrenos y tráilers que ves en la campana de la web; allí eliges cuáles quieres.' }
  },
}
