import { getOutputChannelUri } from '../GetOutputChannelUri/GetOutputChannelUri.ts'
import * as OutputWorker from '../OutputWorker/OutputWorker.ts'

export const handleOutputChannelChange = (extensionId: string, outputChannelId: unknown, applicationId?: string): void => {
  // the output channel id comes from an extension over RPC
  if (typeof outputChannelId !== 'string' || !outputChannelId) {
    throw new TypeError('Output channel id must be a non-empty string')
  }
  OutputWorker.send('Output.handleExtensionOutputChange', getOutputChannelUri(extensionId, outputChannelId), applicationId)
}
