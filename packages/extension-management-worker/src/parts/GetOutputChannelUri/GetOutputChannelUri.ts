export const outputChannelProtocol = 'extension-output://'

export const getOutputChannelUri = (extensionId: string, outputChannelId: string): string => {
  return `${outputChannelProtocol}${encodeURIComponent(extensionId)}/${encodeURIComponent(outputChannelId)}`
}
